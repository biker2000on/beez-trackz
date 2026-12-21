"use client";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { RecordHeader } from "@/components/record/record-header";
import { useProductBatches } from "./hooks";
import { formatDate, formatMoney, todayISO } from "./format";
import { NoteText } from "@/components/record/source-note";
import { useUnits } from "@/lib/use-units";
import { EditBatchButton } from "./product-batch-dialogs";
import { batchStatus, kindLabel, type BatchStatus } from "./product-kinds";

const STATUS_BADGE: Record<
  BatchStatus,
  { label: string; variant: "destructive" | "secondary" | "accent" }
> = {
  voided: { label: "Voided", variant: "destructive" },
  finished: { label: "Finished", variant: "secondary" },
  setting: { label: "Not ready yet", variant: "accent" },
  in_progress: { label: "In progress", variant: "accent" },
};

export function ProductBatchRecord({ id }: { id: string }) {
  const { formatHoney, formatTemperature } = useUnits();
  const batches = useProductBatches();
  const batch = batches.data?.find((b) => b.id === id);
  if (batches.isPending) return <p>Loading batch...</p>;
  if (batches.isError)
    return (
      <p>
        Could not load this batch.{" "}
        <button className="underline" onClick={() => batches.refetch()}>
          Retry
        </button>
      </p>
    );
  if (!batch)
    return (
      <p>
        Batch not found.{" "}
        <Link href="/production/products">Open hive products</Link>
      </p>
    );
  const status = batchStatus(batch, todayISO());
  const badge = STATUS_BADGE[status];
  const hold = [
    batch.holdTempC != null ? `at ${formatTemperature(batch.holdTempC)}` : "",
    batch.holdDays != null
      ? `for ${batch.holdDays} ${batch.holdDays === 1 ? "day" : "days"}`
      : "",
  ].filter(Boolean);
  return (
    <div className="atlas-workspace">
      <RecordHeader
        name={batch.productName}
        collectionHref="/production/products"
        status={<Badge variant={badge.variant}>{badge.label}</Badge>}
        context={[
          kindLabel(batch.kind),
          `Started ${formatDate(batch.startedAt)}`,
          batch.finishedAt &&
            `${status === "setting" ? "Ready" : "Finished"} ${formatDate(batch.finishedAt)}`,
        ]}
        secondary={
          batch.voidedAt ? undefined : <EditBatchButton batch={batch} variant="outline" />
        }
      />
      <section className="atlas-records">
        <div className="atlas-record">
          <h2 className="font-semibold">Inputs and source</h2>
          <p className="mt-2 text-sm">
            {batch.honeyLbs == null
              ? "Honey input not recorded"
              : `${formatHoney(batch.honeyLbs)} honey`}
            {batch.waterLiters ? ` / ${batch.waterLiters} L water` : ""}
            {batch.propolisAmount
              ? ` / ${batch.propolisAmount} ${batch.propolisUnit} propolis`
              : ""}
          </p>
          {batch.harvestLotId && (
            <Link
              className="text-sm underline"
              href={`/production/lots/${batch.harvestLotId}`}
            >
              Source lot {batch.harvestLotCode}
            </Link>
          )}
          {(batch.seedLbs != null || batch.seedSource) && (
            <p className="text-sm">
              Seed: {batch.seedLbs != null ? `${formatHoney(batch.seedLbs)} ` : ""}
              {batch.seedSource ?? "creamed honey"}
            </p>
          )}
          {hold.length > 0 && <p className="text-sm">Held {hold.join(" ")}</p>}
          {batch.yeast && <p className="text-sm">Yeast: {batch.yeast}</p>}
          {batch.vessel && <p className="text-sm">Vessel: {batch.vessel}</p>}
        </div>
        <div className="atlas-record">
          <h2 className="font-semibold">Output and costs</h2>
          <p className="mt-2">{batch.quantityOut} units produced</p>
          <p className="text-sm text-muted-foreground">
            {formatMoney(batch.totalCost)} total cost /{" "}
            {formatMoney(batch.costPerUnit)} per unit
          </p>
          <NoteText
            text={batch.notes}
            className="mt-3 whitespace-pre-wrap text-sm"
            sourceClassName="mt-1"
          />
          {batch.voidReason && (
            <p className="text-sm text-destructive">
              Void reason: {batch.voidReason}
            </p>
          )}
        </div>
      </section>
      <Link href="/stock?tab=finished" className="underline">
        Current finished stock
      </Link>
    </div>
  );
}
