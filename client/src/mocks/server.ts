import { setupServer } from "msw/node";

import { catalogMockHandlers } from "./catalogHandlers";
import { handlers } from "./handlers";
import { userMockHandlers } from "./userHandlers";

/** For future vitest use (client/CLAUDE.md: MSW + vitest + testing-library). */
export const server = setupServer(...handlers, ...catalogMockHandlers, ...userMockHandlers);
