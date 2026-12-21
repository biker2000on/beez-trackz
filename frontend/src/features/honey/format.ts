/** Formatting helpers shared across the honey feature. */

import {
  GRAMS_PER_POUND,
  formatHoneyMass,
  parseHoneyMassInput,
  type UnitsSystem,
} from "@/lib/units";

/** Today's date in local time as a YYYY-MM-DD string (for date inputs). */
export function todayISO(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Friendly display for an API date (RFC3339 or YYYY-MM-DD): "Jul 23, 2026".
 * Dates are stored as calendar days, so only the date part is used.
 */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatLbs(value: number, units?: UnitsSystem): string {
  if (units) {
    return formatHoneyMass(value, units)?.text ?? "";
  }
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} lbs`;
}

/** Typed honey/lot weight with optional suffix. Canonical pounds. */
export function parseHoneyWeight(raw: string, units: UnitsSystem): number | null {
  return parseHoneyMassInput(raw, units);
}

/** Preferred-system number to put in a mass input (no unit suffix). */
export function honeyInputDisplay(
  pounds: number | null | undefined,
  units: UnitsSystem,
): string {
  if (pounds == null || !Number.isFinite(pounds)) return "";
  // Always the unit the input is labelled with: formatHoneyMass drops to oz or
  // g for small weights, and a bare "8" in a pounds input means 8 lb.
  const value = units === "metric" ? (pounds * GRAMS_PER_POUND) / 1000 : pounds;
  return String(Number(value.toFixed(2)));
}

export function formatMoney(value: number): string {
  return value.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

/** Parse a numeric input string; empty or invalid becomes null. */
export function parseNum(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}
