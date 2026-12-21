import type { CatalogProduct, CatalogProductKind, ProductBatch } from "./types";

export const PRODUCT_KINDS: { value: CatalogProductKind; label: string }[] = [
  { value: "creamed_honey", label: "Creamed honey" },
  { value: "hot_honey", label: "Hot honey" },
  { value: "mead", label: "Mead" },
  { value: "propolis", label: "Propolis" },
  { value: "tincture", label: "Tincture" },
];

/** Raw propolis is sold straight off the harvest, so it is never batched. */
export const BATCH_KINDS = PRODUCT_KINDS.filter((kind) => kind.value !== "propolis");

export function kindLabel(kind: string) {
  return PRODUCT_KINDS.find((item) => item.value === kind)?.label ?? kind.replaceAll("_", " ");
}

/** "Creamed Honey · half pint" */
export function productLabel(product: Pick<CatalogProduct, "name" | "sizeLabel">) {
  return product.sizeLabel ? `${product.name} · ${product.sizeLabel}` : product.name;
}

/** Kinds made from bulk honey; the rest are made from propolis. */
export function usesHoney(kind: string) {
  return kind === "creamed_honey" || kind === "hot_honey" || kind === "mead";
}

export type BatchStatus = "voided" | "finished" | "setting" | "in_progress";

/** A finish date still ahead is when the batch will be ready, not that it is. */
export function batchStatus(
  batch: Pick<ProductBatch, "voidedAt" | "finishedAt">,
  today: string,
): BatchStatus {
  if (batch.voidedAt) return "voided";
  if (!batch.finishedAt) return "in_progress";
  return batch.finishedAt.slice(0, 10) <= today ? "finished" : "setting";
}
