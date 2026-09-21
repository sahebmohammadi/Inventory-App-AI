import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DatePicker } from "./DatePicker";

function Harness({ initial, onChange, ...props }: { initial?: string; onChange?: (day: string) => void; min?: string; max?: string; clearable?: boolean }) {
  const [day, setDay] = useState(initial ?? "");
  return (
    <DatePicker
      aria-label="From"
      value={day}
      onValueChange={(next) => {
        setDay(next);
        onChange?.(next);
      }}
      {...props}
    />
  );
}

describe("DatePicker", () => {
  it("shows the placeholder, then the chosen day as YYYY-MM-DD", async () => {
    const onChange = vi.fn();
    render(<Harness initial="" max="2026-06-30" onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: "From: Pick a date" }));
    await userEvent.click(screen.getByRole("button", { name: /June 12th, 2026/ }));

    expect(onChange).toHaveBeenCalledWith("2026-06-12");
    expect(screen.getByRole("button", { name: /^From: Jun 12, 2026$/ })).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("disables days outside min and max", async () => {
    render(<Harness initial="2026-06-15" min="2026-06-10" max="2026-06-20" />);

    await userEvent.click(screen.getByRole("button", { name: /^From:/ }));

    expect(screen.getByRole("button", { name: /June 9th, 2026/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /June 21st, 2026/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /June 10th, 2026/ })).toBeEnabled();
  });

  it("clears to an empty string when clearable", async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-06-15" clearable onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: "Clear From" }));

    expect(onChange).toHaveBeenCalledWith("");
    expect(screen.queryByRole("button", { name: "Clear From" })).not.toBeInTheDocument();
  });
});
