package production

import (
	"context"
	"errors"
	"math"
	"time"

	"github.com/biker2000on/beez-trackz/backend/internal/app"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// kindCreamedHoney is the one batch kind made with a seed and a cold rest.
const kindCreamedHoney = "creamed_honey"

// Hold temperatures outside this range are a unit mix-up (55 °F sent as 55 °C)
// rather than a place anyone creams honey.
const (
	minHoldTempC = -30.0
	maxHoldTempC = 40.0
)

// BatchDetails is everything about a batch that never moves stock: how it was
// made and when it was ready. RecordBatch stores it with the batch;
// UpdateBatchDetails can correct it afterwards. The honey, lot, product, start
// date and quantity are ledger facts and change only by voiding the batch.
type BatchDetails struct {
	FinishedAt    *time.Time
	SeedLbs       *float64
	SeedSource    *string
	HoldTempC     *float64
	HoldDays      *int
	WaterLiters   *float64
	Yeast, Vessel *string
	Notes         *string
}

// validate applies the rules a new batch and an edited one share.
func (d BatchDetails) validate(op, kind string, startedAt time.Time) error {
	if d.FinishedAt != nil && d.FinishedAt.Before(startedAt) {
		return app.Invalid(op, "the finish date cannot be before the start date")
	}
	if kind != kindCreamedHoney &&
		(d.SeedLbs != nil || trim(d.SeedSource) != nil || d.HoldTempC != nil || d.HoldDays != nil) {
		return app.Invalid(op, "seed honey and hold details only apply to creamed honey")
	}
	if d.SeedLbs != nil && (!finite(*d.SeedLbs) || *d.SeedLbs <= 0) {
		return app.Invalid(op, "seed honey must be greater than zero")
	}
	if d.HoldTempC != nil && (!finite(*d.HoldTempC) || *d.HoldTempC < minHoldTempC || *d.HoldTempC > maxHoldTempC) {
		return app.Invalid(op, "hold temperature must be between -30 and 40 °C (-22 and 104 °F)")
	}
	if d.HoldDays != nil && (*d.HoldDays <= 0 || *d.HoldDays > 3650) {
		return app.Invalid(op, "days held must be between 1 and 3650")
	}
	if d.WaterLiters != nil && (!finite(*d.WaterLiters) || *d.WaterLiters < 0) {
		return app.Invalid(op, "water must not be negative")
	}
	return nil
}

func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }

// UpdateBatchDetails corrects a batch in place. edit receives the stored
// details and changes the ones the operator sent. A nil expenseIDs leaves the
// linked expenses alone; an empty one unlinks them all.
func UpdateBatchDetails(
	ctx context.Context, uow *app.UnitOfWork, batchID uuid.UUID,
	edit func(*BatchDetails), expenseIDs []uuid.UUID,
) error {
	const op = "update product batch"
	var (
		kind      string
		startedAt time.Time
		voidedAt  *time.Time
		details   BatchDetails
	)
	err := uow.QueryRow(ctx, `
		SELECT kind, started_at, voided_at, finished_at, seed_lbs, seed_source,
		       hold_temp_c, hold_days, water_liters, yeast, vessel, notes
		FROM product_batches WHERE id=$1 FOR UPDATE`, batchID).
		Scan(&kind, &startedAt, &voidedAt, &details.FinishedAt, &details.SeedLbs,
			&details.SeedSource, &details.HoldTempC, &details.HoldDays,
			&details.WaterLiters, &details.Yeast, &details.Vessel, &details.Notes)
	if errors.Is(err, pgx.ErrNoRows) {
		return app.NotFound(op, "batch not found")
	}
	if err != nil {
		return wrapDB(op, err)
	}
	if voidedAt != nil {
		return app.Conflict(op, "this batch is voided and can no longer be edited")
	}
	edit(&details)
	if err := details.validate(op, kind, startedAt); err != nil {
		return err
	}
	if _, err := uow.Exec(ctx, `
		UPDATE product_batches
		SET finished_at=$2, seed_lbs=$3, seed_source=$4, hold_temp_c=$5, hold_days=$6,
		    water_liters=$7, yeast=$8, vessel=$9, notes=$10
		WHERE id=$1`,
		batchID, details.FinishedAt, details.SeedLbs, trim(details.SeedSource),
		details.HoldTempC, details.HoldDays, details.WaterLiters,
		trim(details.Yeast), trim(details.Vessel), trim(details.Notes)); err != nil {
		return classifyCommandDB(op, err)
	}
	if expenseIDs == nil {
		return nil
	}
	return replaceBatchExpenses(ctx, uow, op, batchID, uniqueUUIDs(expenseIDs))
}

// replaceBatchExpenses makes the linked expenses exactly ids. Only newly linked
// ones must be live: an expense deleted after it was linked can stay linked, so
// it never blocks an unrelated edit.
func replaceBatchExpenses(
	ctx context.Context, uow *app.UnitOfWork, op string, batchID uuid.UUID, ids []uuid.UUID,
) error {
	if _, err := uow.Exec(ctx,
		`DELETE FROM product_batch_expenses WHERE batch_id=$1 AND NOT (expense_id=ANY($2))`,
		batchID, ids); err != nil {
		return classifyCommandDB(op, err)
	}
	if _, err := uow.Exec(ctx, `
		INSERT INTO product_batch_expenses(batch_id, expense_id)
		SELECT $1, e.id FROM expenses e
		WHERE e.id=ANY($2) AND e.deleted_at IS NULL
		ON CONFLICT DO NOTHING`, batchID, ids); err != nil {
		return classifyCommandDB(op, err)
	}
	var linked int
	if err := uow.QueryRow(ctx,
		`SELECT COUNT(*)::int FROM product_batch_expenses WHERE batch_id=$1`, batchID).
		Scan(&linked); err != nil {
		return wrapDB(op, err)
	}
	if linked != len(ids) {
		return app.NotFound(op, "invalid expense")
	}
	return nil
}
