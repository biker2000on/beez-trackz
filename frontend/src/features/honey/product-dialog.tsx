"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { GRAMS_PER_OUNCE, parsePropolisMassInput, type UnitsSystem } from "@/lib/units";
import { useUnits } from "@/lib/use-units";

import { FormError } from "./form-error";
import { parseNum } from "./format";
import { useCreateProduct, useUpdateProduct } from "./hooks";
import { PRODUCT_KINDS, kindLabel } from "./product-kinds";
import type { CatalogProduct, CatalogProductKind } from "./types";

function netGramsDisplay(grams: number | null, units: UnitsSystem) {
  if (grams === null) return "";
  return String(Number((units === "us" ? grams / GRAMS_PER_OUNCE : grams).toFixed(3)));
}

/**
 * Add or edit a catalog product. `fixedKind` is the batch form asking for a
 * product it can use: the kind is then stated, not offered.
 */
export function ProductDialog({
  open,
  onOpenChange,
  product,
  fixedKind,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: CatalogProduct;
  fixedKind?: CatalogProductKind;
  onCreated?: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{product ? `Edit ${product.name}` : "Add catalog product"}</DialogTitle>
          <DialogDescription>
            {product
              ? "Past sales keep the price they were recorded at."
              : "One finished item you sell, in one size. Add another product for each other size."}
          </DialogDescription>
        </DialogHeader>
        {/* Mounted per opening, so every opening starts from the saved values. */}
        <ProductForm
          product={product}
          fixedKind={fixedKind}
          onDone={(id) => {
            onOpenChange(false);
            if (id) onCreated?.(id);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ProductForm({
  product,
  fixedKind,
  onDone,
}: {
  product?: CatalogProduct;
  fixedKind?: CatalogProductKind;
  onDone: (createdId?: string) => void;
}) {
  const { units, propolisSuffix } = useUnits();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const idPrefix = React.useId();
  const [name, setName] = React.useState(product?.name ?? "");
  const [kind, setKind] = React.useState<CatalogProductKind>(
    product?.kind ?? fixedKind ?? "creamed_honey",
  );
  const [unit, setUnit] = React.useState(product?.unit ?? "jar");
  const [price, setPrice] = React.useState(product ? product.defaultPrice.toFixed(2) : "");
  const [sizeLabel, setSizeLabel] = React.useState(product?.sizeLabel ?? "");
  // null until typed in: the stored weight then follows the display units and
  // an edit that never touches it sends nothing back.
  const [netGramsInput, setNetGramsInput] = React.useState<string | null>(null);
  const [isActive, setIsActive] = React.useState(product?.isActive ?? true);
  const [attempted, setAttempted] = React.useState(false);

  const kindLocked = product !== undefined || fixedKind !== undefined;
  const honeyWeight = kind === "creamed_honey" || kind === "hot_honey";
  const showNetGrams = honeyWeight || kind === "propolis" || kind === "tincture";
  const netGramsText = netGramsInput ?? netGramsDisplay(product?.netGrams ?? null, units);
  const netGrams = parsePropolisMassInput(netGramsText, units);
  const parsedPrice = parseNum(price);
  const pending = create.isPending || update.isPending;

  const errors: { name?: string; price?: string; netGrams?: string } = {};
  if (!name.trim()) errors.name = "Name the product.";
  if (parsedPrice === null || parsedPrice < 0) errors.price = "Enter a price, 0 or more.";
  if (showNetGrams && netGramsText.trim() === "" && kind === "propolis") {
    errors.netGrams = "Raw propolis needs the weight sold per unit.";
  } else if (showNetGrams && netGramsText.trim() !== "" && (netGrams === null || netGrams <= 0)) {
    errors.netGrams = "Enter a weight above 0.";
  }
  const shown = attempted ? errors : {};

  function submit() {
    setAttempted(true);
    if (pending || Object.keys(errors).length > 0 || parsedPrice === null) return;
    if (product) {
      update.mutate(
        {
          id: product.id,
          name: name.trim(),
          unit,
          defaultPrice: parsedPrice,
          sizeLabel: sizeLabel.trim(),
          isActive,
          ...(showNetGrams && netGramsInput !== null
            ? netGrams !== null
              ? { netGrams }
              : { clearNetGrams: true }
            : {}),
        },
        { onSuccess: () => onDone() },
      );
      return;
    }
    create.mutate(
      {
        name: name.trim(),
        kind,
        unit,
        defaultPrice: parsedPrice,
        sizeLabel: sizeLabel.trim() || undefined,
        netGrams: showNetGrams && netGrams !== null ? netGrams : undefined,
      },
      { onSuccess: (created) => onDone(created.id) },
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
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-name`}>Name</Label>
        <Input
          id={`${idPrefix}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={shown.name ? true : undefined}
          aria-describedby={`${idPrefix}-name-error`}
        />
        <FormError id={`${idPrefix}-name-error`} message={shown.name} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-kind`}>Kind</Label>
          {kindLocked ? (
            <Input id={`${idPrefix}-kind`} value={kindLabel(kind)} disabled />
          ) : (
            <Select value={kind} onValueChange={(value) => setKind(value as CatalogProductKind)}>
              <SelectTrigger id={`${idPrefix}-kind`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRODUCT_KINDS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-unit`}>Unit</Label>
          <Select value={unit} onValueChange={setUnit}>
            <SelectTrigger id={`${idPrefix}-unit`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {["jar", "bottle", "tin", "each"].map((value) => (
                <SelectItem key={value} value={value}>{value}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-price`}>Default price</Label>
          <Input
            id={`${idPrefix}-price`}
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            aria-invalid={shown.price ? true : undefined}
            aria-describedby={`${idPrefix}-price-error`}
          />
          <FormError id={`${idPrefix}-price-error`} message={shown.price} />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${idPrefix}-size`}>Size (optional)</Label>
          <Input
            id={`${idPrefix}-size`}
            value={sizeLabel}
            onChange={(event) => setSizeLabel(event.target.value)}
            placeholder="half pint, 750ml"
          />
        </div>
      </div>
      {showNetGrams && (
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-net`}>
            {honeyWeight
              ? `Honey per ${unit === "each" ? "unit" : unit} (${propolisSuffix}, optional)`
              : `Net mass${kind === "propolis" ? "" : " (optional)"} (${propolisSuffix})`}
          </Label>
          <Input
            id={`${idPrefix}-net`}
            inputMode="decimal"
            value={netGramsText}
            onChange={(event) => setNetGramsInput(event.target.value)}
            placeholder={`e.g. 10 ${propolisSuffix}`}
            aria-invalid={shown.netGrams ? true : undefined}
            aria-describedby={`${idPrefix}-net-error`}
          />
          <FormError id={`${idPrefix}-net-error`} message={shown.netGrams} />
          <p className="text-xs text-muted-foreground">
            {honeyWeight
              ? "The net weight on the label, seed included. Suffixes like 340 g are accepted."
              : kind === "propolis"
              ? "Raw propolis per unit sold; each sale takes this much off propolis on hand. Suffixes like 2 oz are accepted."
              : "Propolis per bottle, for reference. Suffixes like 2 oz are accepted."}
          </p>
        </div>
      )}
      {product && (
        <div className="flex items-start gap-2">
          <Checkbox
            id={`${idPrefix}-active`}
            checked={isActive}
            onCheckedChange={(checked) => setIsActive(checked === true)}
          />
          <div className="grid gap-0.5">
            <Label htmlFor={`${idPrefix}-active`}>Active</Label>
            <p className="text-xs text-muted-foreground">
              An inactive product keeps its history and can&apos;t be picked for a new
              batch. Any still on hand can be sold.
            </p>
          </div>
        </div>
      )}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {product ? "Save changes" : "Save product"}
        </Button>
      </DialogFooter>
    </ShortcutForm>
  );
}
