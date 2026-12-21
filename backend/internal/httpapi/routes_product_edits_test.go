package httpapi

import (
	"context"
	"net/http"
	"testing"

	"github.com/google/uuid"
)

func seedCreamedProduct(t *testing.T, server *Server) uuid.UUID {
	t.Helper()
	response, body := call(t, server.productCreate, adminRequest(
		http.MethodPost, "/api/v1/products", map[string]any{
			"name": "Creamed Honey", "kind": "creamed_honey", "unit": "jar",
			"sizeLabel": "half pint", "defaultPrice": 12,
		}))
	if response.Code != http.StatusCreated {
		t.Fatalf("create product = %d %v", response.Code, body)
	}
	return uuid.MustParse(body["id"].(string))
}

func patchBatch(t *testing.T, server *Server, id uuid.UUID, body map[string]any) (int, map[string]any) {
	t.Helper()
	response, decoded := call(t, server.productBatchUpdate, adminRequest(
		http.MethodPatch, "/api/v1/product-batches/"+id.String(), body, "id", id.String()))
	return response.Code, decoded
}

func onlyBatch(t *testing.T, server *Server) map[string]any {
	t.Helper()
	rows := callArray(t, server.productBatchList, adminRequest(
		http.MethodGet, "/api/v1/product-batches", nil))
	if len(rows) != 1 {
		t.Fatalf("batch list returned %d rows, want 1", len(rows))
	}
	return rows[0]
}

func seedBatchExpense(t *testing.T, server *Server, description string, cents int) uuid.UUID {
	t.Helper()
	var id uuid.UUID
	if err := server.pool.QueryRow(context.Background(), `
		INSERT INTO expenses (expense_date, category, description, amount_cents)
		VALUES (CURRENT_DATE, 'grocery', $1, $2) RETURNING id`, description, cents).Scan(&id); err != nil {
		t.Fatalf("seed expense: %v", err)
	}
	return id
}

// The seed is bought in, so the lot gives up only its own pounds; the seed's
// weight, source and price are still on the batch.
func TestCreamedHoneyBatchRecordsSeedAndHoldThenEdits(t *testing.T) {
	server := honeyTestServer(t)
	seedHarvest(t, server, 100)
	productID := seedCreamedProduct(t, server)
	lotID := seedFixtureLot(t, server, 50)
	seedCost := seedBatchExpense(t, server, "Creamed honey seed", 2643)
	before, err := honeyBulkOnHand(context.Background(), server.pool)
	if err != nil {
		t.Fatal(err)
	}

	response, body := call(t, server.productBatchCreate, adminRequest(
		http.MethodPost, "/api/v1/product-batches", map[string]any{
			"kind": "creamed_honey", "productId": productID.String(), "harvestLotId": lotID.String(),
			"startedAt": "2026-12-13", "finishedAt": "2026-12-20", "honeyLbs": 27, "quantityOut": 48,
			"seedLbs": 3, "seedSource": "Store brand", "holdTempC": 12.8, "holdDays": 7,
			"expenseIds": []string{seedCost.String()},
		}))
	if response.Code != http.StatusCreated {
		t.Fatalf("create batch = %d %v", response.Code, body)
	}
	batchID := uuid.MustParse(body["id"].(string))
	after, err := honeyBulkOnHand(context.Background(), server.pool)
	if err != nil {
		t.Fatal(err)
	}
	if drawn := before.BulkOnHandLbs - after.BulkOnHandLbs; drawn < 26.99 || drawn > 27.01 {
		t.Errorf("batch drew %v lb of bulk honey, want 27 (never the seed)", drawn)
	}
	row := onlyBatch(t, server)
	if row["seedLbs"] != 3.0 || row["seedSource"] != "Store brand" || row["holdTempC"] != 12.8 ||
		row["holdDays"] != 7.0 || row["ingredientCost"] != 26.43 || row["finishedAt"] == nil {
		t.Errorf("batch details did not round-trip: %v", row)
	}

	// An edit changes what it names, clears on null, and leaves the rest and the stock alone.
	jars := seedBatchExpense(t, server, "Half pint jars", 1000)
	code, body := patchBatch(t, server, batchID, map[string]any{
		"holdDays": 9, "seedSource": nil, "notes": "smooth",
		"expenseIds": []string{seedCost.String(), jars.String()},
	})
	if code != http.StatusOK {
		t.Fatalf("edit = %d %v", code, body)
	}
	row = onlyBatch(t, server)
	if row["holdDays"] != 9.0 || row["seedSource"] != nil || row["notes"] != "smooth" ||
		row["seedLbs"] != 3.0 || row["holdTempC"] != 12.8 || row["ingredientCost"] != 36.43 {
		t.Errorf("edited batch = %v", row)
	}
	if got := productOnHand(t, server, productID); got != 48 {
		t.Errorf("on hand after a details edit = %d, want 48", got)
	}

	// An expense deleted after it was linked must not block other edits.
	if _, err := server.pool.Exec(context.Background(),
		`UPDATE expenses SET deleted_at=now() WHERE id=$1`, jars); err != nil {
		t.Fatal(err)
	}
	if code, body = patchBatch(t, server, batchID, map[string]any{
		"expenseIds": []string{seedCost.String(), jars.String()}}); code != http.StatusOK {
		t.Errorf("edit keeping a deleted expense = %d %v", code, body)
	}
	if code, _ = patchBatch(t, server, batchID, map[string]any{"expenseIds": []string{}}); code != http.StatusOK {
		t.Errorf("unlink = %d", code)
	}
	if row = onlyBatch(t, server); row["ingredientCost"] != 0.0 {
		t.Errorf("ingredient cost after unlinking = %v", row["ingredientCost"])
	}

	for name, refused := range map[string]map[string]any{
		"finish before start": {"finishedAt": "2026-12-01"},
		"fahrenheit as C":     {"holdTempC": 55},
		"zero days":           {"holdDays": 0},
		"negative seed":       {"seedLbs": -1},
		"stock quantity":      {"quantityOut": 47},
		"honey weight":        {"honeyLbs": 28},
		"nothing":             {},
	} {
		if code, body := patchBatch(t, server, batchID, refused); code != http.StatusBadRequest {
			t.Errorf("%s = %d %v, want 400", name, code, body)
		}
	}
	if code, _ := patchBatch(t, server, batchID, map[string]any{
		"expenseIds": []string{uuid.NewString()}}); code != http.StatusNotFound {
		t.Errorf("unknown expense = %d, want 404", code)
	}

	call(t, server.productBatchVoid, adminRequest(http.MethodPost,
		"/api/v1/product-batches/"+batchID.String()+"/void", nil, "id", batchID.String()))
	if code, _ := patchBatch(t, server, batchID, map[string]any{"notes": "late"}); code != http.StatusConflict {
		t.Errorf("edit of a voided batch = %d, want 409", code)
	}
	if code, _ := patchBatch(t, server, uuid.New(), map[string]any{"notes": "x"}); code != http.StatusNotFound {
		t.Errorf("edit of a missing batch = %d, want 404", code)
	}
}

func TestSeedDetailsRefusedOnOtherKinds(t *testing.T) {
	server := honeyTestServer(t)
	seedHarvest(t, server, 100)
	batchID := seedProductBatch(t, server, seedCatalogProduct(t, server, "Hot honey", 14), 5, 8)
	if code, _ := patchBatch(t, server, batchID, map[string]any{"seedLbs": 1}); code != http.StatusBadRequest {
		t.Errorf("seed on hot honey = %d, want 400", code)
	}
	if code, body := patchBatch(t, server, batchID, map[string]any{"notes": "extra hot"}); code != http.StatusOK {
		t.Errorf("notes on hot honey = %d %v", code, body)
	}
}

// Stock pages read the inventory item's own name, so a rename has to reach it.
func TestProductEditRenamesItsStockItem(t *testing.T) {
	server := honeyTestServer(t)
	seedHarvest(t, server, 100)
	productID := seedCatalogProduct(t, server, "Hot hony", 14)
	other := seedCatalogProduct(t, server, "Taken", 9)
	seedProductBatch(t, server, productID, 5, 8)
	patch := func(id uuid.UUID, body map[string]any) int {
		response, _ := call(t, server.productUpdate, adminRequest(
			http.MethodPatch, "/api/v1/products/"+id.String(), body, "id", id.String()))
		return response.Code
	}

	if code := patch(productID, map[string]any{
		"name": "Hot honey", "sizeLabel": "8 oz", "defaultPrice": 15.5, "isActive": false}); code != http.StatusOK {
		t.Fatalf("edit = %d", code)
	}
	var name, itemName string
	var cents int
	var active bool
	read := func() {
		t.Helper()
		if err := server.pool.QueryRow(context.Background(), `
			SELECT p.name, p.default_price_cents, p.is_active, i.name
			FROM product_catalog p JOIN inventory_items i ON i.id=p.item_id WHERE p.id=$1`, productID).
			Scan(&name, &cents, &active, &itemName); err != nil {
			t.Fatal(err)
		}
	}
	read()
	if name != "Hot honey" || cents != 1550 || active || itemName != "Hot honey - 8 oz" {
		t.Errorf("after edit: %q %d active=%v item %q", name, cents, active, itemName)
	}
	if code := patch(productID, map[string]any{"sizeLabel": ""}); code != http.StatusOK {
		t.Errorf("clear size = %d", code)
	}
	if read(); itemName != "Hot honey" {
		t.Errorf("item name after clearing the size = %q", itemName)
	}
	if code := patch(productID, map[string]any{"name": "Taken"}); code != http.StatusConflict {
		t.Errorf("duplicate name = %d, want 409", code)
	}
	// No batch yet means no stock item; the edit still works.
	if code := patch(other, map[string]any{"name": "Renamed"}); code != http.StatusOK {
		t.Errorf("rename without stock = %d", code)
	}
	if code := patch(uuid.New(), map[string]any{"name": "Ghost"}); code != http.StatusNotFound {
		t.Errorf("missing product = %d, want 404", code)
	}
}

func TestHoneyRateFallsBackToTheLastHarvestYear(t *testing.T) {
	rates := map[int]float64{2025: 2, 2026: 3}
	for year, want := range map[int]struct {
		year int
		rate float64
	}{2024: {0, 0}, 2025: {2025, 2}, 2026: {2026, 3}, 2028: {2026, 3}} {
		if gotYear, gotRate := productHoneyRateFor(rates, year); gotYear != want.year || gotRate != want.rate {
			t.Errorf("honey of %d = %d at %v, want %d at %v", year, gotYear, gotRate, want.year, want.rate)
		}
	}
}

// Honey is priced by the year it was harvested: spending from before the first
// recorded harvest, and from other seasons, stays off the batch.
func TestBatchHoneyIsPricedAtItsHarvestYear(t *testing.T) {
	server := honeyTestServer(t)
	seedHarvest(t, server, 100)
	ctx := context.Background()
	for _, statement := range []string{
		`UPDATE honey_harvests SET date='2026-07-19'`,
		`INSERT INTO honey_harvests (hive_id, date, super_weight_before, super_weight_after, calculated_honey_weight)
		 SELECT hive_id, '2025-07-10', 50, 0, 50 FROM honey_harvests LIMIT 1`,
		`INSERT INTO expenses (expense_date, category, description, amount_cents) VALUES
		 ('2021-04-01', 'equipment', 'extractor', 900000),
		 ('2025-04-01', 'other', 'last season', 10000),
		 ('2026-04-01', 'other', 'this season', 34000)`,
	} {
		if _, err := server.pool.Exec(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	seed := seedBatchExpense(t, server, "Creamed honey seed", 2643)
	lotID := seedFixtureLot(t, server, 50)
	productID := seedCreamedProduct(t, server)
	response, body := call(t, server.productBatchCreate, adminRequest(
		http.MethodPost, "/api/v1/product-batches", map[string]any{
			"kind": "creamed_honey", "productId": productID.String(), "harvestLotId": lotID.String(),
			"startedAt": "2026-12-13", "honeyLbs": 27, "quantityOut": 48,
			"expenseIds": []string{seed.String()},
		}))
	if response.Code != http.StatusCreated {
		t.Fatalf("create batch = %d %v", response.Code, body)
	}

	// $340 over 100 lb is $3.40 a pound, whatever 2021 and 2025 spent.
	price := func(extracted string) map[string]any {
		if _, err := server.pool.Exec(ctx,
			`UPDATE harvest_lots SET extraction_date=$1::date WHERE id=$2`, extracted, lotID); err != nil {
			t.Fatal(err)
		}
		return onlyBatch(t, server)
	}
	if row := price("2026-07-19"); row["honeyCost"] != 91.80 || row["honeyCostYear"] != 2026.0 ||
		row["totalCost"] != 118.23 {
		t.Errorf("2026 honey = %v in %v, total %v; want 91.80 in 2026, 118.23",
			row["honeyCost"], row["honeyCostYear"], row["totalCost"])
	}
	// The lot decides, not the day the batch was made.
	if row := price("2025-07-10"); row["honeyCost"] != 54.00 || row["honeyCostYear"] != 2025.0 {
		t.Errorf("2025 honey = %v in %v, want 54.00 in 2025", row["honeyCost"], row["honeyCostYear"])
	}
	if row := price("2024-07-10"); row["honeyCost"] != 0.0 || row["honeyCostYear"] != nil {
		t.Errorf("honey from before any harvest = %v in %v, want unpriced", row["honeyCost"], row["honeyCostYear"])
	}
}
