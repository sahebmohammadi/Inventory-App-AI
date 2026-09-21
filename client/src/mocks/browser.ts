import { setupWorker } from "msw/browser";

import { catalogMockHandlers } from "./catalogHandlers";
import { productMockHandlers } from "./productHandlers";
import { handlers } from "./handlers";
import { userMockHandlers } from "./userHandlers";

export const worker = setupWorker(...handlers, ...catalogMockHandlers, ...productMockHandlers, ...userMockHandlers);
