"use client";

import * as React from "react";
import Link from "next/link";
import {
  createColumnHelper,
  useTable,
} from "@tanstack/react-table";
import { Plus } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DataGrid,
  DataGridCellAction,
  type DataGridColumnMeta,
  dataGridFeatures,
} from "@/components/ui/data-grid";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShortcutForm } from "@/components/ui/shortcut-form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { GRAMS_PER_OUNCE, parsePropolisMassInput } from "@/lib/units";
import { useUnits } from "@/lib/use-units";

import { formatDate, formatMoney, parseNum, todayISO } from "./format";
import {
  useAdjustProduct,
  useApiaryOptions,
  useCreatePropolisHarvest,
  useHiveOptions,
  useProductBatches,
  useProductCatalog,
  usePropolisHarvests,
  useVoidProductBatch,
} from "./hooks";
import { AddBatchDialog, EditBatchButton } from "./product-batch-dialogs";
import { ProductDialog } from "./product-dialog";
import { kindLabel } from "./product-kinds";
import type {
  CatalogProduct,
  ProductBatch,
  PropolisHarvest,
} from "./types";

/** Raw propolis is sold off the harvest ledger: whole units that fit in grams on hand. */
function propolisUnitsLeft(gramsOnHand: number, netGrams: number) {
  if (netGrams <= 0) return 0;
  return Math.max(0, Math.floor((gramsOnHand + 1e-9) / netGrams));
}

// --- table models ---

const gridFeatures = dataGridFeatures;
const catalogColumnHelper = createColumnHelper<
  typeof gridFeatures,
  CatalogProduct
>();
const harvestColumnHelper = createColumnHelper<
  typeof gridFeatures,
  PropolisHarvest
>();
const batchColumnHelper = createColumnHelper<typeof gridFeatures, ProductBatch>();

const rightAligned: DataGridColumnMeta = {
  align: "right",
  cellClassName: "tabular-nums",
};

/** A voided batch row keeps its content but is dimmed, like the old row-level opacity. */
function dimIfVoided(voided: boolean, content: React.ReactNode) {
  return voided ? <div className="opacity-60">{content}</div> : content;
}

export function HiveProductsPage() {
  const { formatHoney, formatPropolis } = useUnits();
  const catalog = useProductCatalog();
  const harvests = usePropolisHarvests();
  const batches = useProductBatches();

  const propolisOnHandGrams = catalog.data?.propolisOnHandGrams ?? 0;
  const catalogItems = React.useMemo(
    () => catalog.data?.items ?? [],
    [catalog.data],
  );
  const harvestRows = React.useMemo(
    () => harvests.data ?? [],
    [harvests.data],
  );
  const batchRows = React.useMemo(() => batches.data ?? [], [batches.data]);

  const catalogColumns = React.useMemo(
    () =>
      catalogColumnHelper.columns([
        catalogColumnHelper.accessor((r) => r.name, {
          id: "name",
          header: "Name",
          meta: { cellClassName: "font-medium" } satisfies DataGridColumnMeta,
          cell: ({ row: { original: item } }) => (
            <>
              {item.name}
              {!item.isActive && (
                <Badge variant="outline" className="ml-2 text-muted-foreground">
                  inactive
                </Badge>
              )}
            </>
          ),
        }),
        catalogColumnHelper.accessor((r) => r.kind, {
          id: "kind",
          header: "Kind",
          meta: { cellClassName: "capitalize" } satisfies DataGridColumnMeta,
          cell: ({ row }) => kindLabel(row.original.kind),
        }),
        catalogColumnHelper.accessor((r) => r.sizeLabel, {
          id: "size",
          header: "Size",
          cell: ({ row }) => row.original.sizeLabel ?? row.original.unit,
        }),
        catalogColumnHelper.accessor((r) => r.netGrams, {
          id: "netMass",
          header: "Net weight",
          meta: rightAligned,
          cell: ({ row }) =>
            row.original.netGrams != null
              ? formatPropolis(row.original.netGrams)
              : "—",
        }),
        catalogColumnHelper.accessor((r) => r.defaultPrice, {
          id: "price",
          header: "Price",
          cell: ({ row }) => formatMoney(row.original.defaultPrice),
        }),
        catalogColumnHelper.accessor((r) => r.onHand, {
          id: "onHand",
          header: "On hand",
          meta: rightAligned,
          cell: ({ row: { original: item } }) => (
            <>
              {item.kind === "propolis" && item.netGrams
                ? propolisUnitsLeft(propolisOnHandGrams, item.netGrams)
                : item.onHand}
              {item.givenAway > 0 && (
                <span className="ml-1 text-xs text-muted-foreground">
                  ({item.givenAway} given away)
                </span>
              )}
              {item.adjusted !== 0 && (
                <span className="ml-1 text-xs text-muted-foreground">
                  ({item.adjusted > 0 ? "+" : ""}
                  {item.adjusted} adj)
                </span>
              )}
            </>
          ),
        }),
        catalogColumnHelper.display({
          id: "actions",
          header: "",
          meta: {
            headClassName: "w-0",
            cellClassName: "p-1 text-right",
          } satisfies DataGridColumnMeta,
          cell: ({ row: { original: item } }) => (
            <DataGridCellAction className="flex justify-end">
              <EditProductButton product={item} />
              {item.kind !== "propolis" && <AdjustProductDialog product={item} />}
            </DataGridCellAction>
          ),
        }),
      ]),
    [formatPropolis, propolisOnHandGrams],
  );

  const harvestColumns = React.useMemo(
    () =>
      harvestColumnHelper.columns([
        harvestColumnHelper.accessor((r) => r.date, {
          id: "date",
          header: "Date",
          cell: ({ row }) => formatDate(row.original.date),
        }),
        harvestColumnHelper.accessor((r) => r.hiveName ?? r.apiaryName ?? "", {
          id: "source",
          header: "Source",
          cell: ({ row: { original: row } }) =>
            row.hiveName
              ? `${row.hiveName}${row.apiaryName ? ` · ${row.apiaryName}` : ""}`
              : row.apiaryName ?? "Apiary",
        }),
        harvestColumnHelper.accessor((r) => (r.unit === "ounces" ? r.amount * GRAMS_PER_OUNCE : r.amount), {
          id: "amount",
          header: "Amount",
          meta: rightAligned,
          cell: ({ row: { original: row } }) =>
            formatPropolis(
              row.unit === "ounces" ? row.amount * GRAMS_PER_OUNCE : row.amount,
            ),
        }),
      ]),
    [formatPropolis],
  );

  const batchColumns = React.useMemo(
    () =>
      batchColumnHelper.columns([
        batchColumnHelper.accessor((r) => r.startedAt, {
          id: "date",
          header: "Date",
          cell: ({ row: { original: row } }) =>
            dimIfVoided(row.voidedAt != null, formatDate(row.startedAt)),
        }),
        batchColumnHelper.accessor((r) => r.productName, {
          id: "product",
          header: "Product",
          cell: ({ row: { original: row } }) =>
            dimIfVoided(
              row.voidedAt != null,
              <>
                <Link className="underline-offset-4 hover:underline" href={`/production/products/batches/${row.id}`}>{row.productName}</Link>
                <span className="ml-1 text-xs text-muted-foreground">
                  {kindLabel(row.kind)}
                </span>
                {row.voidedAt && (
                  <Badge variant="outline" className="ml-2">
                    voided
                  </Badge>
                )}
              </>,
            ),
        }),
        batchColumnHelper.display({
          id: "inputs",
          header: "Inputs",
          meta: {
            cellClassName: "text-sm text-muted-foreground",
          } satisfies DataGridColumnMeta,
          cell: ({ row: { original: row } }) =>
            dimIfVoided(
              row.voidedAt != null,
              <>
                {row.honeyLbs != null ? `${formatHoney(row.honeyLbs)} honey` : ""}
                {row.harvestLotCode ? ` · ${row.harvestLotCode}` : ""}
                {row.seedLbs != null ? ` · ${formatHoney(row.seedLbs)} seed` : ""}
                {row.propolisAmount != null
                  ? ` · ${formatPropolis(
                      row.propolisUnit === "ounces"
                        ? row.propolisAmount * GRAMS_PER_OUNCE
                        : row.propolisAmount,
                    )} propolis`
                  : ""}
              </>,
            ),
        }),
        batchColumnHelper.accessor((r) => r.quantityOut, {
          id: "out",
          header: "Out",
          meta: rightAligned,
          cell: ({ row: { original: row } }) =>
            dimIfVoided(row.voidedAt != null, row.quantityOut),
        }),
        batchColumnHelper.accessor((r) => r.totalCost, {
          id: "cost",
          header: "Cost",
          meta: rightAligned,
          cell: ({ row: { original: row } }) =>
            dimIfVoided(
              row.voidedAt != null,
              row.totalCost > 0 ? (
                <>
                  {formatMoney(row.totalCost)}
                  <span className="ml-1 block text-xs text-muted-foreground">
                    {formatMoney(row.costPerUnit)}/unit
                  </span>
                  {row.honeyCost > 0 && (
                    <span className="ml-1 block text-xs text-muted-foreground">
                      {formatMoney(row.honeyCost)} honey
                      {row.ingredientCost > 0
                        ? ` + ${formatMoney(row.ingredientCost)} expenses`
                        : ""}
                    </span>
                  )}
                </>
              ) : (
                "—"
              ),
            ),
        }),
        batchColumnHelper.display({
          id: "actions",
          header: "",
          meta: {
            headClassName: "w-0",
            cellClassName: "p-1 text-right",
          } satisfies DataGridColumnMeta,
          cell: ({ row: { original: row } }) =>
            !row.voidedAt ? (
              <DataGridCellAction className="flex justify-end">
                <EditBatchButton batch={row} />
                <VoidBatchButton batch={row} />
              </DataGridCellAction>
            ) : null,
        }),
      ]),
    [formatHoney, formatPropolis],
  );

  const catalogTable = useTable({
    features: gridFeatures,
    columns: catalogColumns,
    data: catalogItems,
    getRowId: (row) => row.id,
  });
  const harvestTable = useTable({
    features: gridFeatures,
    columns: harvestColumns,
    data: harvestRows,
    getRowId: (row) => row.id,
  });
  const batchTable = useTable({
    features: gridFeatures,
    columns: batchColumns,
    data: batchRows,
    getRowId: (row) => row.id,
  });

  if (catalog.isPending || harvests.isPending || batches.isPending) {
    return <Skeleton className="h-72" />;
  }
  if (catalog.isError || harvests.isError || batches.isError) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Could not load hive products.
      </p>
    );
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Catalog</h2>
            <p className="text-sm text-muted-foreground">
              Finished SKUs sold on the same receipt as jars, nucs, and equipment.
            </p>
          </div>
          <AddProductButton />
        </div>
        {(catalog.data?.items.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">No catalog items yet.</p>
        ) : (
          <div className="rounded-lg border">
            <DataGrid table={catalogTable} aria-label="Product catalog" />
          </div>
        )}
        {(catalog.data?.propolisOnHandGrams ?? 0) > 0 && (
          <p className="text-sm text-muted-foreground">
            Raw propolis on hand: {formatPropolis(catalog.data?.propolisOnHandGrams)}
            (does not change honey stock).
          </p>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Propolis harvests</h2>
            <p className="text-sm text-muted-foreground">
              Scraped from a hive or apiary. Never writes to the honey ledger.
            </p>
          </div>
          <AddPropolisDialog />
        </div>
        {harvests.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No propolis harvests yet.</p>
        ) : (
          <div className="rounded-lg border">
            <DataGrid
              table={harvestTable}
              aria-label="Propolis harvests"
              listenOnWindow={false}
            />
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Batches</h2>
            <p className="text-sm text-muted-foreground">
              Creamed, hot honey, and mead consume honey pounds. Tincture consumes propolis.
              Cost is the linked expenses plus the honey, at what its harvest year cost per pound.
            </p>
          </div>
          <AddBatchDialog
            products={catalog.data?.items ?? []}
            propolisOnHandGrams={propolisOnHandGrams}
          />
        </div>
        {batches.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No batches recorded yet.</p>
        ) : (
          <div className="rounded-lg border">
            <DataGrid
              table={batchTable}
              aria-label="Product batches"
              listenOnWindow={false}
            />
          </div>
        )}
      </section>
    </div>
  );
}

function AddProductButton() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus /> Add product
      </Button>
      <ProductDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function EditProductButton({ product }: { product: CatalogProduct }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <ProductDialog open={open} onOpenChange={setOpen} product={product} />
    </>
  );
}

function AddPropolisDialog() {
  const { units, propolisSuffix } = useUnits();
  const create = useCreatePropolisHarvest();
  const hives = useHiveOptions();
  const apiaries = useApiaryOptions();
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(todayISO());
  const [hiveId, setHiveId] = React.useState("none");
  const [apiaryId, setApiaryId] = React.useState("none");
  const [amount, setAmount] = React.useState("");
  const [notes, setNotes] = React.useState("");

  function submit() {
    const grams = parsePropolisMassInput(amount, units);
    if (grams === null || grams <= 0) return;
    if (hiveId === "none" && apiaryId === "none") return;
    create.mutate(
      {
        date,
        hiveId: hiveId === "none" ? undefined : hiveId,
        apiaryId: apiaryId === "none" ? undefined : apiaryId,
        amount: grams,
        unit: "grams",
        notes: notes.trim() || undefined,
      },
      { onSuccess: () => setOpen(false) },
    );
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus /> Record harvest
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record propolis harvest</DialogTitle>
            <DialogDescription>
              Hive or apiary, date, and weight. This does not change honey pounds.
            </DialogDescription>
          </DialogHeader>
          <ShortcutForm
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div className="grid gap-1.5">
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Hive</Label>
                <Select value={hiveId} onValueChange={setHiveId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific hive</SelectItem>
                    {(hives.data ?? []).map((hive) => (
                      <SelectItem key={hive.id} value={hive.id}>
                        {hive.positionLabel} · {hive.apiaryName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Apiary</Label>
                <Select value={apiaryId} onValueChange={setApiaryId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No apiary-only harvest</SelectItem>
                    {(apiaries.data ?? []).map((apiary) => (
                      <SelectItem key={apiary.id} value={apiary.id}>{apiary.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Amount ({propolisSuffix})</Label>
              <Input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder={`e.g. 10 ${propolisSuffix} or 0.5 oz`}
              />
              <p className="text-xs text-muted-foreground">
                Stored in grams. Type a suffix to override the preferred unit.
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label>Notes</Label>
              <Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={create.isPending}>Save harvest</Button>
            </DialogFooter>
          </ShortcutForm>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Undo a wrong batch. A void is not a delete: the honey the batch consumed
 * comes back as a reversing movement and the output stops counting, so the
 * ledger still says what happened. It is refused once the output has been sold
 * or consigned, which the error message explains inline.
 */
function VoidBatchButton({ batch }: { batch: ProductBatch }) {
  const { formatHoney } = useUnits();
  const voidBatch = useVoidProductBatch();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="text-destructive hover:text-destructive"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Void
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Void this batch?</AlertDialogTitle>
            <AlertDialogDescription>
              {`${batch.quantityOut} ${batch.productName} stop counting as on hand` +
                (batch.honeyLbs != null
                  ? `, and the ${formatHoney(batch.honeyLbs)} it consumed goes back to bulk honey`
                  : batch.propolisAmount != null
                    ? ", and the propolis it consumed goes back on hand"
                    : "") +
                ". The batch stays in the list, marked voided."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep batch</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                setError(null);
                voidBatch.mutate(
                  { id: batch.id },
                  {
                    onSuccess: () => setOpen(false),
                    onError: (cause) =>
                      setError(cause instanceof Error ? cause.message : "Void failed"),
                  },
                );
              }}
              disabled={voidBatch.isPending}
            >
              Void batch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * Record shrink or found stock on a catalog SKU — the ledger jars have always
 * had. A negative delta cannot drive the SKU below what is standing at home.
 */
function AdjustProductDialog({ product }: { product: CatalogProduct }) {
  const adjust = useAdjustProduct();
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(todayISO());
  const [delta, setDelta] = React.useState("-1");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  // One key per dialog session: a double-click or retried request lands on the
  // same key and the API refuses the duplicate instead of shrinking twice.
  const [idempotencyKey, setIdempotencyKey] = React.useState(() =>
    crypto.randomUUID(),
  );

  const parsedDelta = parseNum(delta);
  const invalid = parsedDelta === null || !Number.isInteger(parsedDelta) || parsedDelta === 0;

  function submit() {
    if (invalid) return;
    setError(null);
    adjust.mutate(
      {
        productId: product.id,
        date,
        delta: parsedDelta,
        reason: reason.trim() || undefined,
        idempotencyKey,
      },
      {
        onSuccess: () => {
          setDelta("-1");
          setReason("");
          setOpen(false);
          setIdempotencyKey(crypto.randomUUID());
        },
        onError: (cause) =>
          setError(cause instanceof Error ? cause.message : "Adjustment failed"),
      },
    );
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Adjust
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust {product.name}</DialogTitle>
            <DialogDescription>
              A signed count: −1 for a bottle that broke, +1 for one found. Shrink at a
              consignment shop is recorded by their report instead.
            </DialogDescription>
          </DialogHeader>
          <ShortcutForm
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="adjust-date">Date</Label>
                <Input
                  id="adjust-date"
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="adjust-delta">Change</Label>
                <Input
                  id="adjust-delta"
                  type="number"
                  step="1"
                  value={delta}
                  onChange={(event) => setDelta(event.target.value)}
                  aria-invalid={invalid || undefined}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="adjust-reason">Reason</Label>
              <Input
                id="adjust-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="broke in the crate"
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="submit" disabled={adjust.isPending || invalid}>
                Save adjustment
              </Button>
            </DialogFooter>
          </ShortcutForm>
        </DialogContent>
      </Dialog>
    </>
  );
}
