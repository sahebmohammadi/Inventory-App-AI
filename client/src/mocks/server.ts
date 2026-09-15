import { setupServer } from "msw/node";

import { handlers } from "./handlers";

/** For future vitest use (client/CLAUDE.md: MSW + vitest + testing-library). */
export const server = setupServer(...handlers);
