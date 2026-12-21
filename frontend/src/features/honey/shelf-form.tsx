"use client";

/**
 * What "Record a sale" and "Record a give-away" have in common: taking jars
 * and hive products off a shelf. Both forms use the same items, the same
 * availability math, the same counts and the same footer, so anything that can
 * be sold can be given away and a change to one reaches the other. What is left
 * to each form is its own header: who bought it and how they paid, or where it
 * went.
 */

import * as React from "react";
import { ChevronRight, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LotLinesEditor,
  shelfSkus,
  useLotLines,
  type ShelfSku,
} from "@/features/commerce/lot-lines";
import { useStockInventory } from "@/features/commerce/stock-locations-api";
import { GRAMS_PER_OUNCE } from "@/lib/units";
import { cn } from "@/lib/utils";

import { useProductCatalog } from "./hooks";
import type { HoneyInventoryRow } from "./types";

/** "3 jars", "2 units", "3 jars + 1 more" */
export function unitsText(units: number, jars: number): string {
  if (units === 0) return "0 jars";
  if (jars === 0) return `${units} ${units === 1 ? "unit" : "units"}`;
  return `${jars} ${jars === 1 ? "jar" : "jars"}${units > jars ? ` + ${units - jars} more` : ""}`;
}

/**
 * The shelf and the lines drawn from it. Home is the residual of everything
 * consigned out, so every count is per shelf: a merged one would let a sale
 * take jars that are at a shop.
 */
export function useShelfItems({
  open,
  inventory,
  locationId,
  where = "at home",
  selling = false,
  listPrice,
}: {
  open: boolean;
  inventory: HoneyInventoryRow[];
  /** The shelf; home when not given. */
  locationId?: string;
  /** How messages name the shelf. */
  where?: string;
  /** Lines carry a unit price. */
  selling?: boolean;
  /** A price that comes before the item's own default (a wholesale list). */
  listPrice?: (sku: ShelfSku) => number | undefined;
}) {
  const stock = useStockInventory(open);
  const catalog = useProductCatalog();
  const products = React.useMemo(() => catalog.data?.items ?? [], [catalog.data]);
  const homeId = stock.data?.locations.find((row) => row.isHome)?.id;
  const skus = shelfSkus(stock.data?.items, locationId ?? homeId);
  const jarOf = (sku: ShelfSku) => inventory.find((row) => row.jarSizeId === sku.jarSizeId);
  const productOf = (sku: ShelfSku) => products.find((row) => row.id === sku.productId);

  function defaultPrice(sku: ShelfSku): string {
    const listed = listPrice?.(sku);
    if (listed !== undefined) return String(listed);
    if (sku.jarSizeId) {
      const price = jarOf(sku)?.defaultPrice ?? sku.unitPrice;
      return price != null ? String(price) : "";
    }
    const price = productOf(sku)?.defaultPrice ?? sku.unitPrice;
    return price != null && price > 0 ? String(price) : "";
  }

  const lines = useLotLines(skus, {
    where,
    defaultPrice: selling ? defaultPrice : undefined,
  });

  /** Ounces of honey in one unit; null when nobody recorded it. */
  function ouncesOf(sku: ShelfSku): number | null {
    if (sku.jarSizeId) return jarOf(sku)?.honeyOz || null;
    const product = productOf(sku);
    if (!product?.netGrams || !["creamed_honey", "hot_honey"].includes(product.kind)) return null;
    return Math.round((product.netGrams / GRAMS_PER_OUNCE) * 10) / 10;
  }

  let jars = 0;
  let ounces = 0;
  let everyWeightKnown = true;
  for (const { sku, quantity } of lines.filled) {
    if (sku.jarSizeId || productOf(sku)?.unit === "jar") jars += quantity;
    const each = ouncesOf(sku);
    if (each == null) everyWeightKnown = false;
    else ounces += each * quantity;
  }

  return {
    pending: stock.isPending,
    skus,
    lines,
    where,
    products,
    productOf,
    ouncesOf,
    /** Units that are jars, whether of plain honey or a product put up in jars. */
    jars,
    ounces: Math.round(ounces * 10) / 10,
    /** False when a line has no weight on record, so `ounces` is a floor. */
    everyWeightKnown,
  };
}

export type ShelfItems = ReturnType<typeof useShelfItems>;

export function ShelfItemsSection({
  shelf,
  idPrefix,
  error,
}: {
  shelf: ShelfItems;
  /** Unique per form; also names its line test ids. */
  idPrefix: string;
  error?: string | null;
}) {
  return (
    <section aria-label="Items" className="grid gap-1.5">
      {shelf.pending ? (
        <Skeleton className="h-20" />
      ) : (
        <LotLinesEditor
          state={shelf.lines}
          skus={shelf.skus}
          where={shelf.where}
          idPrefix={idPrefix}
          lineTestId={`${idPrefix}-line`}
          emptyText={`No jars or products with stock ${shelf.where}.`}
          sizeHint={(sku) => {
            const oz = shelf.ouncesOf(sku);
            return oz ? ` · ${oz} oz` : "";
          }}
        />
      )}
      <FieldError message={error ?? undefined} />
    </section>
  );
}

/** The running total beside Cancel and the submit button. */
export function ShelfFormFooter({
  total,
  totalTestId,
  submitLabel,
  disabled,
  onCancel,
}: {
  total: React.ReactNode;
  totalTestId: string;
  submitLabel: string;
  disabled: boolean;
  onCancel: () => void;
}) {
  return (
    <DialogFooter className="sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground" aria-live="polite" data-testid={totalTestId}>
        {total}
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={disabled}>
          {submitLabel}
        </Button>
      </div>
    </DialogFooter>
  );
}

/** What the server refused, at the top of the form it was refused from. */
export function ServerError({ error }: { error: unknown }) {
  if (!(error instanceof Error)) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{error.message}</span>
    </div>
  );
}

/** A two-or-three-way choice shown whole, with its label above it. */
export function SegmentedChoice<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  return (
    <div className="grid content-start gap-1.5">
      <span className="text-sm leading-none font-medium" id={`${id}-label`}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        className="inline-flex justify-self-start rounded-md border p-0.5"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-h-8 rounded px-3 text-sm transition-colors",
              value === option.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A heading button that opens and closes the section below it. */
export function Disclosure({
  open,
  onToggle,
  title,
  summary,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  title: string;
  summary?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-8 items-center gap-1.5 text-left text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronRight className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")} />
        <span className="shrink-0">{title}</span>
        {summary && !open ? <span className="truncate font-normal">· {summary}</span> : null}
      </button>
      {open && <div className="grid gap-3 sm:pl-5">{children}</div>}
    </div>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}
