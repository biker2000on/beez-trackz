"use client";

import * as React from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useExpenses } from "@/features/commerce/api";
import { formatFolioAmount } from "@/features/commerce/folio-imports-api";
import {
  parseTemperatureInput,
  temperatureInputDisplay,
  type TemperatureUnit,
  type UnitsSystem,
} from "@/lib/units";
import { useUnits } from "@/lib/use-units";

import { FormError } from "./form-error";
import {
  formatDate,
  formatMoney,
  honeyInputDisplay,
  parseHoneyWeight,
  parseNum,
} from "./format";
import type { ProductBatchDetailsBody } from "./hooks";
import type { ProductBatch } from "./types";

/**
 * The part of a batch that never moves stock, shared by Record batch and Edit
 * batch: finish date, seed, cold rest, mead inputs, expenses and notes. Values
 * are what the inputs hold; `readBatchDetails` turns them into the API body.
 */
export interface BatchDetailsValues {
  /** null while the finish date still follows the start date plus days held. */
  finishedAt: string | null;
  seed: string;
  seedSource: string;
  holdTemp: string;
  holdDays: string;
  waterLiters: string;
  yeast: string;
  vessel: string;
  notes: string;
  expenseIds: string[];
}

export const EMPTY_BATCH_DETAILS: BatchDetailsValues = {
  finishedAt: null,
  seed: "",
  seedSource: "",
  holdTemp: "",
  holdDays: "",
  waterLiters: "",
  yeast: "",
  vessel: "",
  notes: "",
  expenseIds: [],
};

export function batchDetailsValues(
  batch: ProductBatch,
  units: UnitsSystem,
  temperature: TemperatureUnit,
): BatchDetailsValues {
  return {
    // A batch saved with days held but no finish date was left open on purpose,
    // so its blank stays blank instead of being filled in again.
    finishedAt: batch.finishedAt?.slice(0, 10) ?? (batch.holdDays != null ? "" : null),
    seed: honeyInputDisplay(batch.seedLbs, units),
    seedSource: batch.seedSource ?? "",
    holdTemp: temperatureInputDisplay(batch.holdTempC, temperature),
    holdDays: batch.holdDays?.toString() ?? "",
    waterLiters: batch.waterLiters?.toString() ?? "",
    yeast: batch.yeast ?? "",
    vessel: batch.vessel ?? "",
    notes: batch.notes ?? "",
    expenseIds: batch.expenseIds,
  };
}

function wholeDays(raw: string): number | null {
  const days = parseNum(raw);
  return days !== null && Number.isInteger(days) && days > 0 && days <= 3650 ? days : null;
}

/** The finish date as shown: the typed one, else start date plus days held. */
function finishDate(values: BatchDetailsValues, kind: string, startedAt: string): string {
  if (values.finishedAt !== null) return values.finishedAt;
  const days = kind === "creamed_honey" ? wholeDays(values.holdDays) : null;
  const start = new Date(`${startedAt}T00:00:00Z`);
  if (days === null || Number.isNaN(start.getTime())) return "";
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0, 10);
}

export type BatchDetailsErrors = Partial<
  Record<"finishedAt" | "seed" | "holdTemp" | "holdDays" | "waterLiters", string>
>;

/** Only the fields the batch's kind has are read, so hidden ones never save. */
export function readBatchDetails(
  values: BatchDetailsValues,
  kind: string,
  startedAt: string,
  units: UnitsSystem,
  temperature: TemperatureUnit,
): { body: Required<ProductBatchDetailsBody>; errors: BatchDetailsErrors } {
  const errors: BatchDetailsErrors = {};
  const creamed = kind === "creamed_honey";
  const mead = kind === "mead";
  const finishedAt = finishDate(values, kind, startedAt);
  if (finishedAt && startedAt && finishedAt < startedAt) {
    errors.finishedAt = "The finish date is before the start date.";
  }
  const seedLbs = creamed ? parseHoneyWeight(values.seed, units) : null;
  if (creamed && values.seed.trim() && (seedLbs === null || seedLbs <= 0)) {
    errors.seed = "Enter a weight above 0.";
  }
  const holdTempC = creamed ? parseTemperatureInput(values.holdTemp, temperature) : null;
  if (creamed && values.holdTemp.trim() && (holdTempC === null || holdTempC < -30 || holdTempC > 40)) {
    errors.holdTemp = "Enter a temperature from -22 to 104 °F (-30 to 40 °C).";
  }
  const holdDays = creamed ? wholeDays(values.holdDays) : null;
  if (creamed && values.holdDays.trim() && holdDays === null) {
    errors.holdDays = "Enter whole days, 1 or more.";
  }
  const waterLiters = mead ? parseNum(values.waterLiters) : null;
  if (mead && values.waterLiters.trim() && (waterLiters === null || waterLiters < 0)) {
    errors.waterLiters = "Enter liters, 0 or more.";
  }
  return {
    errors,
    body: {
      finishedAt: finishedAt || null,
      seedLbs,
      seedSource: (creamed && values.seedSource.trim()) || null,
      holdTempC,
      holdDays,
      waterLiters,
      yeast: (mead && values.yeast.trim()) || null,
      vessel: (mead && values.vessel.trim()) || null,
      notes: values.notes.trim() || null,
      expenseIds: values.expenseIds,
    },
  };
}

interface FieldsProps {
  idPrefix: string;
  kind: string;
  values: BatchDetailsValues;
  errors: BatchDetailsErrors;
  onChange: (patch: Partial<BatchDetailsValues>) => void;
}

export function FinishDateField({
  idPrefix,
  kind,
  values,
  errors,
  onChange,
  startedAt,
}: FieldsProps & { startedAt: string }) {
  const value = finishDate(values, kind, startedAt);
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={`${idPrefix}-finished`}>Finished (optional)</Label>
      <Input
        id={`${idPrefix}-finished`}
        type="date"
        value={value}
        onChange={(event) => onChange({ finishedAt: event.target.value })}
        aria-invalid={errors.finishedAt ? true : undefined}
        aria-describedby={`${idPrefix}-finished-error`}
      />
      <FormError id={`${idPrefix}-finished-error`} message={errors.finishedAt} />
      {values.finishedAt === null && value && (
        <p className="text-xs text-muted-foreground">Start date plus days held.</p>
      )}
    </div>
  );
}

export function BatchMakingFields({ idPrefix, kind, values, errors, onChange }: FieldsProps) {
  const { honeySuffix, temperature } = useUnits();
  if (kind === "mead") {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-water`}>Water (L)</Label>
          <Input
            id={`${idPrefix}-water`}
            inputMode="decimal"
            value={values.waterLiters}
            onChange={(event) => onChange({ waterLiters: event.target.value })}
            aria-invalid={errors.waterLiters ? true : undefined}
            aria-describedby={`${idPrefix}-water-error`}
          />
          <FormError id={`${idPrefix}-water-error`} message={errors.waterLiters} />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-yeast`}>Yeast</Label>
          <Input
            id={`${idPrefix}-yeast`}
            value={values.yeast}
            onChange={(event) => onChange({ yeast: event.target.value })}
          />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-vessel`}>Vessel</Label>
          <Input
            id={`${idPrefix}-vessel`}
            value={values.vessel}
            onChange={(event) => onChange({ vessel: event.target.value })}
          />
        </div>
      </div>
    );
  }
  if (kind !== "creamed_honey") return null;
  return (
    <>
      <div className="grid grid-cols-[2fr_3fr] gap-3">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-seed`}>Seed honey ({honeySuffix})</Label>
          <Input
            id={`${idPrefix}-seed`}
            inputMode="decimal"
            value={values.seed}
            onChange={(event) => onChange({ seed: event.target.value })}
            placeholder="optional"
            aria-invalid={errors.seed ? true : undefined}
            aria-describedby={`${idPrefix}-seed-error ${idPrefix}-seed-hint`}
          />
          <FormError id={`${idPrefix}-seed-error`} message={errors.seed} />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-seed-source`}>Seed source</Label>
          <Input
            id={`${idPrefix}-seed-source`}
            value={values.seedSource}
            onChange={(event) => onChange({ seedSource: event.target.value })}
            placeholder="brand or earlier batch"
          />
        </div>
        <p id={`${idPrefix}-seed-hint`} className="col-span-2 text-xs text-muted-foreground">
          Creamed honey you stirred in to start the crystals. It is not taken from a
          harvest lot; link what you paid for it below.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-hold-temp`}>
            Held at (°{temperature.toUpperCase()})
          </Label>
          <Input
            id={`${idPrefix}-hold-temp`}
            inputMode="decimal"
            value={values.holdTemp}
            onChange={(event) => onChange({ holdTemp: event.target.value })}
            placeholder={temperature === "f" ? "e.g. 55" : "e.g. 13"}
            aria-invalid={errors.holdTemp ? true : undefined}
            aria-describedby={`${idPrefix}-hold-temp-error`}
          />
          <FormError id={`${idPrefix}-hold-temp-error`} message={errors.holdTemp} />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-hold-days`}>Days held</Label>
          <Input
            id={`${idPrefix}-hold-days`}
            inputMode="numeric"
            value={values.holdDays}
            onChange={(event) => onChange({ holdDays: event.target.value })}
            aria-invalid={errors.holdDays ? true : undefined}
            aria-describedby={`${idPrefix}-hold-days-error`}
          />
          <FormError id={`${idPrefix}-hold-days-error`} message={errors.holdDays} />
        </div>
      </div>
    </>
  );
}

export function BatchExpensesField({
  idPrefix,
  kind,
  values,
  onChange,
}: Omit<FieldsProps, "errors">) {
  const expenses = useExpenses();
  const byId = React.useMemo(
    () => new Map((expenses.data ?? []).map((expense) => [expense.id, expense])),
    [expenses.data],
  );
  const label = (id: string) => {
    const expense = byId.get(id);
    if (!expense) return expenses.isPending ? "Loading…" : "Deleted expense";
    return `${expense.description} · ${formatDate(expense.expenseDate)} · ${formatFolioAmount(
      "expense",
      expense.amount,
      formatMoney,
    )}`;
  };
  const available = (expenses.data ?? []).filter(
    (expense) => !values.expenseIds.includes(expense.id),
  );
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`${idPrefix}-expense`}>
        {kind === "creamed_honey" ? "Seed and ingredient expenses" : "Ingredient expenses"}{" "}
        (optional)
      </Label>
      {values.expenseIds.length > 0 && (
        <ul className="grid gap-1">
          {values.expenseIds.map((id) => (
            <li
              key={id}
              className="flex items-center justify-between gap-2 rounded-md border px-3 py-1 text-sm"
            >
              <span className="min-w-0 break-words">{label(id)}</span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Unlink ${byId.get(id)?.description ?? "expense"}`}
                onClick={() =>
                  onChange({ expenseIds: values.expenseIds.filter((other) => other !== id) })
                }
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Select
        value=""
        onValueChange={(id) => {
          if (id) onChange({ expenseIds: [...values.expenseIds, id] });
        }}
      >
        <SelectTrigger id={`${idPrefix}-expense`}>
          <SelectValue placeholder="Link an expense" />
        </SelectTrigger>
        <SelectContent>
          {available.map((expense) => (
            <SelectItem key={expense.id} value={expense.id}>
              {label(expense.id)}
            </SelectItem>
          ))}
          {available.length === 0 && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No other expenses recorded.
            </div>
          )}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        The full amount of each one counts toward what this batch cost.
      </p>
    </div>
  );
}

export function BatchNotesField({
  idPrefix,
  values,
  onChange,
}: Pick<FieldsProps, "idPrefix" | "values" | "onChange">) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`${idPrefix}-notes`}>Notes</Label>
      <Textarea
        id={`${idPrefix}-notes`}
        rows={2}
        value={values.notes}
        onChange={(event) => onChange({ notes: event.target.value })}
      />
    </div>
  );
}
