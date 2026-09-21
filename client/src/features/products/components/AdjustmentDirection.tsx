import { ChoiceGroup } from "./ChoiceGroup";

export type Direction = "INCREASE" | "DECREASE";

const DIRECTIONS: readonly Direction[] = ["INCREASE", "DECREASE"];
const DIRECTION_LABEL: Record<Direction, string> = { INCREASE: "Increase", DECREASE: "Decrease" };

const DIRECTION_EXAMPLES: Record<Direction, readonly string[]> = {
  INCREASE: ["Found extra during a stock count", "Returned by a customer"],
  DECREASE: ["Stolen or lost", "Expired or damaged"],
};

export const REASON_PLACEHOLDER: Record<Direction, string> = {
  INCREASE: "e.g. Found extra during stock count",
  DECREASE: "e.g. Expired, past use-by date",
};

/** The Increase/Decrease toggle for an ADJUSTMENT, with example reasons for the chosen side. */
export function AdjustmentDirection({
  value,
  onChange,
}: {
  value: Direction;
  onChange: (direction: Direction) => void;
}) {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        For stock that changed without a delivery or a sale.
      </p>
      <ChoiceGroup
        labelId="adjustment-direction-label"
        label="Direction"
        options={DIRECTIONS}
        value={value}
        labelOf={(option) => DIRECTION_LABEL[option]}
        onChange={onChange}
      />
      <div className="text-sm text-muted-foreground">
        <p id="adjustment-examples-label">{DIRECTION_LABEL[value]} when stock is:</p>
        <ul aria-labelledby="adjustment-examples-label" className="mt-1 list-disc pl-5">
          {DIRECTION_EXAMPLES[value].map((example) => (
            <li key={example}>{example}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
