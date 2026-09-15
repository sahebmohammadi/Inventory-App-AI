import { Router } from "express";

import { authRouter } from "./auth.routes.js";

/** Aggregates every domain router. */
export const router = Router();

router.use("/auth", authRouter);
