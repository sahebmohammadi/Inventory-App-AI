import { setupWorker } from "msw/browser";

import { catalogMockHandlers } from "./catalogHandlers";
import { handlers } from "./handlers";

export const worker = setupWorker(...handlers, ...catalogMockHandlers);
