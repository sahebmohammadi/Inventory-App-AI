import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Opens a `Dropdown` and picks the option with this label. The list renders in a portal. */
export async function chooseOption(user: UserEvent, trigger: HTMLElement, optionName: string) {
  await user.click(trigger);
  await user.click(await screen.findByRole("option", { name: optionName }));
}
