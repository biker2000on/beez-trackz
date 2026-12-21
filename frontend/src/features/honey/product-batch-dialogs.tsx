"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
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
import { useHarvestLots } from "@/features/commerce/api";
import { GRAMS_PER_OUNCE, GRAMS_PER_POUND, parsePropolisMassInput } from "@/lib/units";
import { useUnits } from "@/lib/use-units";

import {
  BatchExpensesField,
  BatchMakingFields,
  BatchNotesField,
  EMPTY_BATCH_DETAILS,
  FinishDateField,
  batchDetailsValues,
  readBatchDetails,
  type BatchDetailsValues,
} from "./batch-details-form";
import { FormError } from "./form-error";
import { formatDate, parseHoneyWeight, parseNum, todayISO } from "./format";
import {
  useCreateProductBatch,
  useHoneyLotBalances,
  usePropolisHarvests,
  useUpdateProductBatch,
  type ProductBatchDetailsBody,
} from "./hooks";
import { ProductDialog } from "./product-dialog";
import { BATCH_KINDS, kindLabel, productLabel, usesHoney } from "./product-kinds";
import type { CatalogProduct, CatalogProductKind, ProductBatch } from "./types";

export function AddBatchDialog({
  products,
  propolisOnHandGrams,
}: {
  products: CatalogProduct[];
  /** Raw propolis on hand across every harvest (the catalog's one figure). */
  propolisOnHandGrams: number;
}) {
  const [open, setOpen] = React.useState(false);
  const [kind, setKind] = React.useState<CatalogProductKind>("creamed_honey");
  const [productId, setProductId] = React.useState("");
  const [addingProduct, setAddingProduct] = React.useState(false);

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus /> Record batch
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record a batch</DialogTitle>
            <DialogDescription>
              Takes the honey or propolis you used out of stock and adds the finished
              product.
            </DialogDescription>
          </DialogHeader>
          <AddBatchForm
            products={products}
            propolisOnHandGrams={propolisOnHandGrams}
            kind={kind}
            onKindChange={setKind}
            productId={productId}
            onProductChange={setProductId}
            onAddProduct={() => setAddingProduct(true)}
            onDone={() => setOpen(false)}
          />
          {/* Beside the form, not in it: React bubbles a submit through portals,
              so nesting it would save the batch along with the product. */}
          <ProductDialog
            open={addingProduct}
            onOpenChange={setAddingProduct}
            fixedKind={kind}
            onCreated={setProductId}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function AddBatchForm({
  products,
  propolisOnHandGrams,
  kind,
  onKindChange,
  productId,
  onProductChange,
  onAddProduct,
  onDone,
}: {
  products: CatalogProduct[];
  propolisOnHandGrams: number;
  kind: CatalogProductKind;
  onKindChange: (kind: CatalogProductKind) => void;
  productId: string;
  onProductChange: (id: string) => void;
  onAddProduct: () => void;
  onDone: () => void;
}) {
  const { units, temperature, honeySuffix, propolisSuffix, formatHoney, formatPropolis } =
    useUnits();
  const create = useCreateProductBatch();
  const lots = useHarvestLots();
  const harvests = usePropolisHarvests();
  const balances = useHoneyLotBalances();
  const [lotId, setLotId] = React.useState("none");
  const [startedAt, setStartedAt] = React.useState(todayISO());
  const [honeyLbs, setHoneyLbs] = React.useState("");
  const [propolisHarvestId, setPropolisHarvestId] = React.useState("");
  const [propolisAmount, setPropolisAmount] = React.useState("");
  const [quantityOut, setQuantityOut] = React.useState("");
  const [details, setDetails] = React.useState<BatchDetailsValues>(EMPTY_BATCH_DETAILS);
  const [attempted, setAttempted] = React.useState(false);

  const matching = products.filter((product) => product.kind === kind && product.isActive);
  const honeyKind = usesHoney(kind);
  const lotRequired = kind === "creamed_honey";
  const selectedProductId = matching.some((product) => product.id === productId)
    ? productId
    : (matching[0]?.id ?? "");
  const selectedProduct = matching.find((product) => product.id === selectedProductId);

  // Bulk pounds left per lot, from the same balance the jarring dialog reads.
  // Lots with nothing left are not offered; the one chosen stays listed.
  const remainingByLot = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const row of balances.data?.lots ?? []) map.set(row.lotId, row.onHandLbs);
    return map;
  }, [balances.data]);
  const lotChoices = (lots.data ?? []).filter(
    (lot) => lot.id === lotId || !balances.data || (remainingByLot.get(lot.id) ?? 0) > 0,
  );
  const lotRemaining = lotId !== "none" ? remainingByLot.get(lotId) : undefined;
  const honeyUsed = honeyKind ? parseHoneyWeight(honeyLbs, units) : null;
  const honeyOver =
    lotRemaining != null && honeyUsed != null && honeyUsed > lotRemaining
      ? lotRemaining
      : null;

  const selectedHarvest = (harvests.data ?? []).find((row) => row.id === propolisHarvestId);
  const harvestGrams = selectedHarvest
    ? selectedHarvest.unit === "ounces"
      ? selectedHarvest.amount * GRAMS_PER_OUNCE
      : selectedHarvest.amount
    : null;
  const propolisUsed = kind === "tincture" ? parsePropolisMassInput(propolisAmount, units) : null;
  const outCount = parseNum(quantityOut);
  const outUnit = selectedProduct
    ? `${selectedProduct.unit}${selectedProduct.sizeLabel ? ` · ${selectedProduct.sizeLabel}` : ""}`
    : "";

  const read = readBatchDetails(details, kind, startedAt, units, temperature);
  const errors: Partial<
    Record<"product" | "startedAt" | "honey" | "lot" | "harvest" | "propolis" | "out", string>
  > = {};
  if (!selectedProductId) {
    errors.product = `Add a ${kindLabel(kind).toLowerCase()} product first.`;
  }
  if (!startedAt) errors.startedAt = "Enter the day you started.";
  if (honeyKind) {
    if (honeyUsed === null || honeyUsed <= 0) errors.honey = "Enter how much honey you used.";
    if (lotRequired && lotId === "none") errors.lot = "Choose the harvest lot it came from.";
  } else {
    if (!propolisHarvestId) errors.harvest = "Choose the harvest it came from.";
    if (propolisUsed === null || propolisUsed <= 0) errors.propolis = "Enter how much you used.";
  }
  if (outCount === null || !Number.isInteger(outCount) || outCount <= 0) {
    errors.out = "Enter how many you made, as a whole number.";
  }
  // Weight out against weight in, so a miscount or a wrong jar weight shows.
  const goneInLbs = (honeyUsed ?? 0) + (read.body.seedLbs ?? 0);
  const jarredLbs =
    honeyKind && selectedProduct?.netGrams && outCount && goneInLbs > 0
      ? (outCount * selectedProduct.netGrams) / GRAMS_PER_POUND
      : null;
  const shown = attempted ? errors : {};
  const shownDetails = attempted ? read.errors : {};
  const patchDetails = (patch: Partial<BatchDetailsValues>) =>
    setDetails((current) => ({ ...current, ...patch }));

  function submit() {
    setAttempted(true);
    if (create.isPending || outCount === null) return;
    if (Object.keys(errors).length > 0 || Object.keys(read.errors).length > 0) return;
    const { body } = read;
    create.mutate(
      {
        kind,
        productId: selectedProductId,
        harvestLotId: !honeyKind || lotId === "none" ? undefined : lotId,
        startedAt,
        finishedAt: body.finishedAt ?? undefined,
        honeyLbs: honeyUsed ?? undefined,
        waterLiters: body.waterLiters ?? undefined,
        yeast: body.yeast ?? undefined,
        vessel: body.vessel ?? undefined,
        seedLbs: body.seedLbs ?? undefined,
        seedSource: body.seedSource ?? undefined,
        holdTempC: body.holdTempC ?? undefined,
        holdDays: body.holdDays ?? undefined,
        propolisHarvestId: kind === "tincture" ? propolisHarvestId : undefined,
        propolisAmount: propolisUsed ?? undefined,
        propolisUnit: kind === "tincture" ? "grams" : undefined,
        quantityOut: outCount,
        notes: body.notes ?? undefined,
        expenseIds: body.expenseIds.length > 0 ? body.expenseIds : undefined,
      },
      { onSuccess: onDone },
    );
  }

  return (
    <ShortcutForm
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-1.5">
          <Label htmlFor="batch-kind">Kind</Label>
          <Select
            value={kind}
            onValueChange={(value) => onKindChange(value as CatalogProductKind)}
          >
            <SelectTrigger id="batch-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BATCH_KINDS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 content-start gap-1.5">
          <Label htmlFor="batch-product">Product</Label>
          <Select
            value={selectedProductId}
            onValueChange={onProductChange}
            disabled={matching.length === 0}
          >
            <SelectTrigger
              id="batch-product"
              aria-invalid={shown.product ? true : undefined}
              aria-describedby="batch-product-error"
            >
              <SelectValue placeholder="None yet" />
            </SelectTrigger>
            <SelectContent>
              {matching.map((product) => (
                <SelectItem key={product.id} value={product.id}>
                  {productLabel(product)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormError id="batch-product-error" message={shown.product} />
        </div>
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            {matching.length === 0
              ? `There is no ${kindLabel(kind).toLowerCase()} product yet. Add the item you sell, with its size and price.`
              : "The finished item this batch makes. Each size you sell is its own product."}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={onAddProduct}>
            <Plus /> Add product
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-1.5">
          <Label htmlFor="batch-started">Started</Label>
          <Input
            id="batch-started"
            type="date"
            value={startedAt}
            onChange={(event) => setStartedAt(event.target.value)}
            aria-invalid={shown.startedAt ? true : undefined}
            aria-describedby="batch-started-error"
          />
          <FormError id="batch-started-error" message={shown.startedAt} />
        </div>
        <FinishDateField
          idPrefix="batch"
          kind={kind}
          startedAt={startedAt}
          values={details}
          errors={shownDetails}
          onChange={patchDetails}
        />
      </div>
      {honeyKind && (
        <>
          <div className="grid grid-cols-[2fr_3fr] gap-3">
            <div className="grid content-start gap-1.5">
              <Label htmlFor="batch-honey">Honey ({honeySuffix})</Label>
              <Input
                id="batch-honey"
                inputMode="decimal"
                value={honeyLbs}
                onChange={(event) => setHoneyLbs(event.target.value)}
                placeholder={`e.g. 27 ${honeySuffix}`}
                aria-invalid={shown.honey ? true : undefined}
                aria-describedby="batch-honey-error"
              />
              <FormError id="batch-honey-error" message={shown.honey} />
            </div>
            <div className="grid min-w-0 content-start gap-1.5">
              <Label htmlFor="batch-lot">Harvest lot{lotRequired ? "" : " (optional)"}</Label>
              <Select value={lotId} onValueChange={setLotId}>
                <SelectTrigger
                  id="batch-lot"
                  aria-invalid={shown.lot ? true : undefined}
                  aria-describedby="batch-lot-error"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {lotRequired ? "Choose a lot" : "Unassigned"}
                  </SelectItem>
                  {lotChoices.map((lot) => (
                    <SelectItem key={lot.id} value={lot.id}>
                      {lot.lotCode}
                      {lot.varietalName ? ` · ${lot.varietalName}` : ""}
                      {remainingByLot.has(lot.id)
                        ? ` · ${formatHoney(remainingByLot.get(lot.id) ?? 0)} left`
                        : ""}
                    </SelectItem>
                  ))}
                  {balances.data && lotChoices.length === 0 && (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">
                      No lot has bulk honey left.
                    </div>
                  )}
                </SelectContent>
              </Select>
              <FormError id="batch-lot-error" message={shown.lot} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {honeyUsed != null && honeyUsed > 0
              ? `Uses ${formatHoney(honeyUsed)}`
              : "Uses no honey yet"}
            {lotRemaining != null && honeyOver == null
              ? ` · leaves ${formatHoney(lotRemaining - (honeyUsed ?? 0))} in ${
                  lots.data?.find((lot) => lot.id === lotId)?.lotCode ?? "the lot"
                }`
              : ""}
          </p>
          {honeyOver != null && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              That is more than the {formatHoney(honeyOver)} left in that lot.
              Saved anyway — check the lot’s numbers if this looks wrong.
            </p>
          )}
        </>
      )}
      <BatchMakingFields
        idPrefix="batch"
        kind={kind}
        values={details}
        errors={shownDetails}
        onChange={patchDetails}
      />
      {kind === "tincture" && (
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="batch-harvest">Propolis harvest</Label>
            <Select value={propolisHarvestId} onValueChange={setPropolisHarvestId}>
              <SelectTrigger
                id="batch-harvest"
                aria-invalid={shown.harvest ? true : undefined}
                aria-describedby="batch-harvest-error"
              >
                <SelectValue placeholder="Harvest" />
              </SelectTrigger>
              <SelectContent>
                {(harvests.data ?? []).map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {formatDate(row.date)} · {formatPropolis(
                      row.unit === "ounces" ? row.amount * GRAMS_PER_OUNCE : row.amount,
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormError id="batch-harvest-error" message={shown.harvest} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="batch-propolis">Amount used ({propolisSuffix})</Label>
            <Input
              id="batch-propolis"
              inputMode="decimal"
              value={propolisAmount}
              onChange={(event) => setPropolisAmount(event.target.value)}
              placeholder={`e.g. 10 ${propolisSuffix}`}
              aria-invalid={shown.propolis ? true : undefined}
              aria-describedby="batch-propolis-error"
            />
            <FormError id="batch-propolis-error" message={shown.propolis} />
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {harvestGrams != null
              ? `${formatPropolis(harvestGrams)} in that harvest · `
              : ""}
            {formatPropolis(propolisOnHandGrams)} propolis on hand in all
            {propolisUsed != null && propolisUsed > 0
              ? ` · uses ${formatPropolis(propolisUsed)}, leaves ${formatPropolis(
                  Math.max(0, propolisOnHandGrams - propolisUsed),
                )}`
              : ""}
          </p>
          {propolisUsed != null && propolisUsed > propolisOnHandGrams && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              That is more propolis than is on hand. Saved anyway if the
              ledger accepts it — check the harvests if this looks wrong.
            </p>
          )}
        </div>
      )}
      <BatchExpensesField
        idPrefix="batch"
        kind={kind}
        values={details}
        onChange={patchDetails}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="batch-out">Quantity out{outUnit ? ` (${outUnit})` : ""}</Label>
        <Input
          id="batch-out"
          type="number"
          min="1"
          value={quantityOut}
          onChange={(event) => setQuantityOut(event.target.value)}
          aria-invalid={shown.out ? true : undefined}
          aria-describedby="batch-out-error"
        />
        <FormError id="batch-out-error" message={shown.out} />
        {outCount != null && outCount > 0 && selectedProduct && (
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {outCount} × {selectedProduct.name}
            {selectedProduct.sizeLabel ? ` ${selectedProduct.sizeLabel}` : ""}
            {" "}({selectedProduct.unit}
            {outCount === 1 ? "" : "s"})
            {jarredLbs != null &&
              ` · ${formatHoney(jarredLbs)} at ${formatPropolis(selectedProduct.netGrams)} each, from the ${formatHoney(goneInLbs)} that went in`}
          </p>
        )}
      </div>
      <BatchNotesField idPrefix="batch" values={details} onChange={patchDetails} />
      <DialogFooter>
        <Button type="submit" disabled={create.isPending}>
          Save batch
        </Button>
      </DialogFooter>
    </ShortcutForm>
  );
}

/** Correct how a saved batch was made. What it moved is changed by voiding it. */
export function EditBatchButton({
  batch,
  variant = "ghost",
}: {
  batch: ProductBatch;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size="sm" variant={variant} onClick={() => setOpen(true)}>
        Edit
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit batch details</DialogTitle>
            <DialogDescription>
              The honey, lot, product, start date and quantity already moved stock. To
              change those, void this batch and record it again.
            </DialogDescription>
          </DialogHeader>
          <EditBatchForm batch={batch} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function EditBatchForm({ batch, onDone }: { batch: ProductBatch; onDone: () => void }) {
  const { units, temperature } = useUnits();
  const update = useUpdateProductBatch();
  const idPrefix = React.useId();
  const startedAt = batch.startedAt.slice(0, 10);
  const [initial] = React.useState(() => batchDetailsValues(batch, units, temperature));
  const [values, setValues] = React.useState(initial);
  const [attempted, setAttempted] = React.useState(false);
  const read = readBatchDetails(values, batch.kind, startedAt, units, temperature);
  const errors = attempted ? read.errors : {};
  const patch = (next: Partial<BatchDetailsValues>) =>
    setValues((current) => ({ ...current, ...next }));

  function submit() {
    setAttempted(true);
    if (update.isPending || Object.keys(read.errors).length > 0) return;
    // Only what changed goes back: a weight shown rounded must not overwrite
    // the exact one it was rounded from.
    const before = readBatchDetails(initial, batch.kind, startedAt, units, temperature).body;
    const body = Object.fromEntries(
      Object.entries(read.body).filter(
        ([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(before[key as keyof ProductBatchDetailsBody]),
      ),
    ) as ProductBatchDetailsBody;
    if (Object.keys(body).length === 0) {
      onDone();
      return;
    }
    update.mutate({ id: batch.id, body }, { onSuccess: onDone });
  }

  return (
    <ShortcutForm
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <FinishDateField
        idPrefix={idPrefix}
        kind={batch.kind}
        startedAt={startedAt}
        values={values}
        errors={errors}
        onChange={patch}
      />
      <BatchMakingFields
        idPrefix={idPrefix}
        kind={batch.kind}
        values={values}
        errors={errors}
        onChange={patch}
      />
      <BatchExpensesField
        idPrefix={idPrefix}
        kind={batch.kind}
        values={values}
        onChange={patch}
      />
      <BatchNotesField idPrefix={idPrefix} values={values} onChange={patch} />
      <DialogFooter>
        <Button type="submit" disabled={update.isPending}>
          Save changes
        </Button>
      </DialogFooter>
    </ShortcutForm>
  );
}
