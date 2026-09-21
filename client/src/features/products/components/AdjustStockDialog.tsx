import type { MovementType, ProductListItem } from "@inventory/shared";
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

import { useRecordMovement } from "../hooks";
import { onHandOf } from "../lib/stockErrors";

type AdjustType = Extract<MovementType, "RECEIVE" | "SHIP">;

const TYPE_LABEL: Record<AdjustType, string> = { RECEIVE: "Receive", SHIP: "Ship" };
const TYPE_DONE: Record<AdjustType, string> = { RECEIVE: "Received", SHIP: "Shipped" };

/** Mount only while open. Receive or ship a whole number of units, with an optional note. */
export function AdjustStockDialog({
  product,
  onOpenChange,
}: {
  product: ProductListItem;
  onOpenChange: (open: boolean) => void;
}) {
  const record = useRecordMovement();
  const [type, setType] = useState<AdjustType>("RECEIVE");
  const [quantityText, setQuantityText] = useState("");
  const [note, setNote] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [onHand, setOnHand] = useState(product.quantity);

  const quantity = Number(quantityText);
  const validQuantity = quantityText.trim() !== "" && Number.isInteger(quantity) && quantity > 0;
  const resulting = validQuantity ? onHand + (type === "RECEIVE" ? quantity : -quantity) : onHand;
  const belowZero = resulting < 0;
  const quantityError =
    quantityText.trim() !== "" && !validQuantity
      ? "Enter a whole number greater than zero."
      : belowZero
        ? `Only ${onHand} ${product.unit} on hand.`
        : null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!validQuantity || belowZero) return;
    setServerError(null);
    record.mutate(
      { productId: product._id, type, quantity, ...(note.trim() ? { note: note.trim() } : {}) },
      {
        onSuccess: () => {
          toast.success(`${TYPE_DONE[type]} ${quantity} ${product.unit} of “${product.title}”.`);
          onOpenChange(false);
        },
        onError: (error) => {
          const code = errorCodeOf(error);
          const current = onHandOf(error);
          if (code === "INSUFFICIENT_STOCK" && current !== undefined) {
            setOnHand(current);
            setServerError(`Not enough stock: only ${current} ${product.unit} on hand.`);
          } else if (code === "PRODUCT_ARCHIVED") {
            setServerError("This product is archived and can't take new movements.");
          } else {
            setServerError("Could not record the movement. Please try again.");
          }
        },
      },
    );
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
          <fieldset className="flex gap-4">
            <legend className="mb-1 text-sm font-medium">Movement</legend>
            {(["RECEIVE", "SHIP"] as const).map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="movement-type"
                  value={option}
                  checked={type === option}
                  onChange={() => setType(option)}
                />
                {TYPE_LABEL[option]}
              </label>
            ))}
          </fieldset>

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
            <Button type="submit" disabled={!validQuantity || belowZero || record.isPending}>
              Record {TYPE_LABEL[type].toLowerCase()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
