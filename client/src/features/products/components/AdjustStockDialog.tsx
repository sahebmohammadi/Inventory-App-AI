import type { MovementType, ProductListItem } from "@inventory/shared";
import { useState, type FormEvent, type KeyboardEvent } from "react";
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
import { MOVEMENT_TYPE_LABEL } from "@/lib/movementType";

import { useRecordMovement } from "../hooks";
import { onHandOf, productErrorMessage } from "../lib/productErrors";

type AdjustType = Extract<MovementType, "RECEIVE" | "SHIP">;

const ADJUST_TYPES: readonly AdjustType[] = ["RECEIVE", "SHIP"];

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

  // Native radio keyboard behaviour: arrows move the selection and the focus together.
  function onTypeKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const index = (ADJUST_TYPES.indexOf(type) + step + ADJUST_TYPES.length) % ADJUST_TYPES.length;
    setType(ADJUST_TYPES[index]!);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
      [index]?.focus();
  }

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
          } else {
            setServerError(
              productErrorMessage(error, "Could not record the movement. Please try again."),
            );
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
          <div className="flex flex-col gap-1.5">
            <span id="movement-type-label" className="text-sm font-medium">
              Movement
            </span>
            <div
              role="radiogroup"
              aria-labelledby="movement-type-label"
              className="grid grid-cols-2 gap-2"
            >
              {ADJUST_TYPES.map((option) => {
                const selected = type === option;
                return (
                  <Button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    variant={selected ? "default" : "outline"}
                    onClick={() => setType(option)}
                    onKeyDown={onTypeKeyDown}
                  >
                    {MOVEMENT_TYPE_LABEL[option]}
                  </Button>
                );
              })}
            </div>
          </div>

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
              Record {MOVEMENT_TYPE_LABEL[type].toLowerCase()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
