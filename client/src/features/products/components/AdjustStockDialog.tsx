import {
  movementSchemas,
  type MovementCreateInput,
  type MovementType,
  type ProductListItem,
} from "@inventory/shared";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorCodeOf } from "@/lib/api";
import { MOVEMENT_TYPE_LABEL, MOVEMENT_TYPES, signedDelta } from "@/lib/movementType";

import { useRecordMovement } from "../hooks";
import { onHandOf, productErrorMessage } from "../lib/productErrors";
import { AdjustmentDirection, REASON_PLACEHOLDER, type Direction } from "./AdjustmentDirection";
import { ChoiceGroup } from "./ChoiceGroup";

/** Mount only while open. Receive, ship, or adjust a whole number of units. */
export function AdjustStockDialog({
  product,
  onOpenChange,
}: {
  product: ProductListItem;
  onOpenChange: (open: boolean) => void;
}) {
  const record = useRecordMovement();
  const [type, setType] = useState<MovementType>("RECEIVE");
  const [direction, setDirection] = useState<Direction>("DECREASE");
  const [quantityText, setQuantityText] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [onHand, setOnHand] = useState(product.quantity);

  const isAdjustment = type === "ADJUSTMENT";
  const quantity = Number(quantityText);
  const validQuantity = quantityText.trim() !== "" && Number.isInteger(quantity) && quantity > 0;
  const adds = type === "RECEIVE" || (isAdjustment && direction === "INCREASE");
  const delta = validQuantity ? (adds ? quantity : -quantity) : 0;
  const resulting = onHand + delta;
  const belowZero = resulting < 0;
  const quantityError =
    quantityText.trim() !== "" && !validQuantity
      ? "Enter a whole number greater than zero."
      : belowZero
        ? `Only ${onHand} ${product.unit} on hand.`
        : null;

  // RECEIVE/SHIP send a magnitude and let the type set the sign; an ADJUSTMENT sends it signed.
  const input: MovementCreateInput = {
    productId: product._id,
    type,
    quantity: isAdjustment ? delta : quantity,
    ...(isAdjustment
      ? { reason: reason.trim() }
      : note.trim()
        ? { note: note.trim() }
        : {}),
  };
  // The shared schema owns the reason rule (required for ADJUSTMENT, 4–200 characters).
  const reasonIssue = isAdjustment
    ? movementSchemas.movementCreateSchema
        .safeParse(input)
        .error?.issues.find((issue) => issue.path[0] === "reason")
    : undefined;
  const reasonError = reason.trim() !== "" && reasonIssue ? "Use 4–200 characters." : null;
  const canSubmit = validQuantity && !belowZero && !reasonIssue && !record.isPending;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setServerError(null);
    record.mutate(input, {
      onSuccess: () => {
        const amount = `${quantity} ${product.unit} of “${product.title}”`;
        toast.success(
          isAdjustment
            ? `Adjusted “${product.title}” by ${signedDelta(delta)} ${product.unit}.`
            : `${type === "RECEIVE" ? "Received" : "Shipped"} ${amount}.`,
        );
        onOpenChange(false);
      },
      onError: (error) => {
        const current = onHandOf(error);
        if (errorCodeOf(error) === "INSUFFICIENT_STOCK" && current !== undefined) {
          setOnHand(current);
          setServerError(`Not enough stock: only ${current} ${product.unit} on hand.`);
        } else {
          setServerError(
            productErrorMessage(error, "Could not record the movement. Please try again."),
          );
        }
      },
    });
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust stock</DialogTitle>
          <DialogDescription>
            {product.title} · {onHand} {product.unit} on hand
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <ChoiceGroup
            labelId="movement-type-label"
            label="Movement"
            options={MOVEMENT_TYPES}
            value={type}
            labelOf={(option) => MOVEMENT_TYPE_LABEL[option]}
            onChange={setType}
          />

          {isAdjustment && <AdjustmentDirection value={direction} onChange={setDirection} />}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="movement-quantity">Quantity ({product.unit})</Label>
            <Input
              id="movement-quantity"
              inputMode="numeric"
              autoComplete="off"
              value={quantityText}
              onChange={(event) => setQuantityText(event.target.value)}
              aria-invalid={quantityError ? true : undefined}
              aria-describedby={quantityError ? "movement-quantity-error" : undefined}
            />
            {quantityError && (
              <p id="movement-quantity-error" role="alert" className="text-sm text-destructive">
                {quantityError}
              </p>
            )}
          </div>

          {isAdjustment ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="movement-reason">Reason</Label>
              <Input
                id="movement-reason"
                autoComplete="off"
                maxLength={200}
                placeholder={REASON_PLACEHOLDER[direction]}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-required
                aria-invalid={reasonError ? true : undefined}
                aria-describedby={reasonError ? "movement-reason-error" : undefined}
              />
              {reasonError && (
                <p id="movement-reason-error" role="alert" className="text-sm text-destructive">
                  {reasonError}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="movement-note">Note (optional)</Label>
              <Input
                id="movement-note"
                autoComplete="off"
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          )}

          <p className="text-sm" aria-live="polite">
            On hand after: <strong className="tabular-nums">{resulting}</strong> {product.unit}
          </p>
          {serverError && (
            <p role="alert" className="text-sm text-destructive">
              {serverError}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!canSubmit} loading={record.isPending}>
              Record {MOVEMENT_TYPE_LABEL[type].toLowerCase()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
