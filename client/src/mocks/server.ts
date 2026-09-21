import { setupServer } from "msw/node";

import { catalogMockHandlers } from "./catalogHandlers";
import { dashboardMockHandlers } from "./dashboardHandlers";
import { productMockHandlers } from "./productHandlers";
import { handlers } from "./handlers";
import { settingsMockHandlers } from "./settingsHandlers";
import { userMockHandlers } from "./userHandlers";

/** For future vitest use (client/CLAUDE.md: MSW + vitest + testing-library). */
export const server = setupServer(...handlers, ...catalogMockHandlers, ...productMockHandlers, ...settingsMockHandlers, ...dashboardMockHandlers, ...userMockHandlers);
