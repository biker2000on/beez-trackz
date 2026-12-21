"use client";

/**
 * Record a give-away (v): the sale form without the money. Same items, same
 * shelf, same footer (see shelf-form.tsx); the header asks where it went
 * instead of who paid.
 */

import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShortcutForm } from "@/components/ui/shortcut-form";
import { Textarea } from "@/components/ui/textarea";

import { todayISO } from "./format";
import { useRecordGiveAway } from "./hooks";
import {
  Disclosure,
  FieldError,
  SegmentedChoice,
  ServerError,
  ShelfFormFooter,
  ShelfItemsSection,
  unitsText,
  useShelfItems,
} from "./shelf-form";
import type { GiveAwayPurpose, HoneyInventoryRow } from "./types";

/**
 * Own use is a give-away to yourself: the same zero-revenue outflow, labelled
 * apart in Orders & register.
 */
const PURPOSES = [
  { value: "gift", label: "Gift / sample" },
  { value: "own_use", label: "Own use" },
] as const;

const emptyDraft = (purpose: GiveAwayPurpose = "gift") => ({
  date: todayISO(),
  purpose,
  reason: "",
  notes: "",
});

export function GiveAwayDialog({
  open,
  onOpenChange,
  inventory,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inventory: HoneyInventoryRow[];
}) {
  const mutation = useRecordGiveAway();
  const shelf = useShelfItems({ open, inventory });
  const { lines } = shelf;
  const { reset: resetLines } = lines;
  const [draft, setDraft] = React.useState(() => emptyDraft());
  const [attempted, setAttempted] = React.useState(false);
  const [showDetails, setShowDetails] = React.useState(false);
  const patch = (next: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...next }));

  function startDraft(purpose?: GiveAwayPurpose) {
    setDraft(emptyDraft(purpose));
    resetLines();
    setAttempted(false);
    setShowDetails(false);
    mutation.reset();
  }

  React.useEffect(() => {
    // Each opening is a new draft.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) startDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function submit(resetAfter: boolean) {
    setAttempted(true);
    if (mutation.isPending || !draft.date || lines.hasErrors || lines.filled.length === 0) return;
    mutation.mutate(
      {
        date: draft.date,
        lines: lines.filled.map(({ line, sku, quantity }) =>
          sku.jarSizeId
            ? { jarSizeId: sku.jarSizeId, harvestLotId: line.lot, quantity }
            : { productId: sku.productId ?? "", quantity },
        ),
        reason: draft.reason.trim() || undefined,
        notes: draft.notes.trim() || undefined,
        purpose: draft.purpose,
      },
      {
        onSuccess: () => {
          // "Save and add another" keeps the purpose: a run of own-use entries
          // stays own use.
          if (resetAfter) startDraft(draft.purpose);
          else onOpenChange(false);
        },
      },
    );
  }

  const ownUse = draft.purpose === "own_use";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-3 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record a give-away</DialogTitle>
          <DialogDescription>
            Jars and products that left for $0. They show in Orders &amp; register, never as revenue.
          </DialogDescription>
        </DialogHeader>
        <ShortcutForm
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit(false);
          }}
          onSubmitAndReset={() => submit(true)}
          onEscape={() => onOpenChange(false)}
          className="grid gap-4"
        >
          <ServerError error={mutation.error} />
          <div className="grid gap-3 sm:grid-cols-[10rem_auto_minmax(0,1fr)]">
            <div className="grid content-start gap-1.5">
              <Label htmlFor="give-date">Date</Label>
              <Input
                id="give-date"
                type="date"
                value={draft.date}
                onChange={(event) => patch({ date: event.target.value })}
              />
              <FieldError
                message={attempted && !draft.date ? "Date is required" : undefined}
              />
            </div>
            <SegmentedChoice
              id="give-purpose"
              label="Where it went"
              value={draft.purpose}
              onChange={(purpose) => patch({ purpose })}
              options={PURPOSES}
            />
            <div className="grid content-start gap-1.5">
              <Label htmlFor="give-reason">
                {ownUse ? "What for (optional)" : "Recipient / reason"}
              </Label>
              <Input
                id="give-reason"
                placeholder={ownUse ? "e.g. baking" : "e.g. neighbors"}
                value={draft.reason}
                onChange={(event) => patch({ reason: event.target.value })}
              />
            </div>
          </div>

          <ShelfItemsSection
            shelf={shelf}
            idPrefix="give"
            error={
              attempted && lines.filled.length === 0 ? "Add at least one jar or product." : null
            }
          />

          <Disclosure
            open={showDetails}
            onToggle={() => setShowDetails((value) => !value)}
            title="More details"
            summary={draft.notes.trim() || "notes"}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="give-notes">Notes</Label>
              <Textarea
                id="give-notes"
                rows={2}
                placeholder="Optional notes"
                value={draft.notes}
                onChange={(event) => patch({ notes: event.target.value })}
              />
            </div>
          </Disclosure>

          <ShelfFormFooter
            totalTestId="give-total"
            total={
              <>
                {unitsText(lines.totalUnits, shelf.jars)}
                {shelf.ounces > 0
                  ? ` · ${shelf.ounces}${shelf.everyWeightKnown ? "" : "+"} oz`
                  : ""}
              </>
            }
            submitLabel={
              mutation.isPending ? "Saving…" : ownUse ? "Record own use" : "Record give-away"
            }
            disabled={mutation.isPending || lines.totalUnits === 0 || lines.hasErrors}
            onCancel={() => onOpenChange(false)}
          />
        </ShortcutForm>
      </DialogContent>
    </Dialog>
  );
}
