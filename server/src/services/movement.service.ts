import type {
  LedgerMeta,
  MovementAuthor,
  MovementCreateInput,
  MovementEntity,
  MovementQuery,
  MovementTotals,
  PageMeta,
} from "@inventory/shared";
import { isValidObjectId, Types, type QueryFilter } from "mongoose";

import { AppError } from "../lib/AppError.js";
import { findPage } from "../lib/listPage.js";
import { roundMoney } from "../lib/money.js";
import { Product } from "../models/product.model.js";
import {
  StockMovement,
  type StockMovementAttrs,
  type StockMovementDoc,
} from "../models/stockMovement.model.js";
import { User, type UserAttrs } from "../models/user.model.js";
import { recordMovement } from "./stock.service.js";

interface Author {
  _id: Types.ObjectId;
  displayName: string;
  email: string;
  role: UserAttrs["role"];
}

const AUTHOR_FIELDS = "displayName email role";
const POPULATE_MOVEMENT = [
  { path: "createdBy", select: AUTHOR_FIELDS },
  { path: "product", select: "title sku" },
];

interface ProductRef {
  _id: Types.ObjectId;
  title: string;
  sku: string;
}

/** What the movement moved in money, from its own price snapshots (never today's prices). */
function valueOf(doc: Pick<StockMovementAttrs, "type" | "delta" | "unitCost" | "unitPrice">): number {
  return roundMoney(doc.type === "SHIP" ? Math.abs(doc.delta) * doc.unitPrice : doc.delta * doc.unitCost);
}

function toEntity(doc: StockMovementDoc): MovementEntity {
  const author = doc.createdBy as unknown as Author;
  const product = doc.product as unknown as ProductRef;
  return {
    _id: doc._id.toString(),
    product: product._id.toString(),
    productRef: { _id: product._id.toString(), title: product.title, sku: product.sku },
    type: doc.type,
    delta: doc.delta,
    quantityAfter: doc.quantityAfter,
    ...(doc.reason ? { reason: doc.reason } : {}),
    ...(doc.note ? { note: doc.note } : {}),
    unitCost: doc.unitCost,
    unitPrice: doc.unitPrice,
    value: valueOf(doc),
    createdBy: {
      _id: author._id.toString(),
      displayName: author.displayName,
      email: author.email,
      role: author.role,
    },
    createdAt: doc.createdAt.toISOString(),
  };
}

async function pageOfMovements(
  filter: QueryFilter<StockMovementAttrs>,
  page: number,
  limit: number,
): Promise<{ items: MovementEntity[]; meta: PageMeta }> {
  const { docs, meta } = await findPage(StockMovement, filter, {
    sortField: "createdAt",
    order: "desc",
    page,
    limit,
  });
  await StockMovement.populate(docs, POPULATE_MOVEMENT);
  return { items: docs.map(toEntity), meta };
}

/** POST /movements — the only HTTP way to write the ledger; attribution is the caller's Account. */
export async function createMovement(
  input: MovementCreateInput,
  userId: Types.ObjectId,
): Promise<MovementEntity> {
  const movement = await recordMovement({ ...input, userId });
  await movement.populate(POPULATE_MOVEMENT);
  return toEntity(movement);
}

/** GET /products/:id/movements — archived products keep a readable history. */
export async function listProductMovements(
  productId: string,
  query: { type?: MovementQuery["type"]; page: number; limit: number },
) {
  if (!isValidObjectId(productId) || !(await Product.exists({ _id: productId }))) {
    throw new AppError("NOT_FOUND", "Product not found");
  }
  return pageOfMovements(
    { product: productId, ...(query.type ? { type: query.type } : {}) },
    query.page,
    query.limit,
  );
}

function ledgerFilter(query: MovementQuery): QueryFilter<StockMovementAttrs> {
  return {
    ...(query.product ? { product: query.product } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.user ? { createdBy: query.user } : {}),
    ...(query.from || query.to
      ? { createdAt: { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lte: query.to } : {}) } }
      : {}),
  };
}

/** Totals over every movement the filter matches, so the strip never depends on the page. */
async function totalsFor(query: MovementQuery): Promise<MovementTotals> {
  // `aggregate` does not cast ids the way `find` does.
  const match: Record<string, unknown> = { ...ledgerFilter(query) };
  if (query.product) match.product = new Types.ObjectId(query.product);
  if (query.user) match.createdBy = new Types.ObjectId(query.user);

  const [row] = await StockMovement.aggregate<{
    unitsIn: number;
    unitsOut: number;
    inboundValue: number;
    income: number;
  }>([
    { $match: match },
    {
      $group: {
        _id: null,
        unitsIn: { $sum: { $cond: [{ $gt: ["$delta", 0] }, "$delta", 0] } },
        unitsOut: { $sum: { $cond: [{ $lt: ["$delta", 0] }, { $abs: "$delta" }, 0] } },
        inboundValue: {
          $sum: { $cond: [{ $eq: ["$type", "RECEIVE"] }, { $multiply: ["$delta", "$unitCost"] }, 0] },
        },
        income: {
          $sum: { $cond: [{ $eq: ["$type", "SHIP"] }, { $multiply: [{ $abs: "$delta" }, "$unitPrice"] }, 0] },
        },
      },
    },
  ]);
  return {
    unitsIn: row?.unitsIn ?? 0,
    unitsOut: row?.unitsOut ?? 0,
    inboundValue: roundMoney(row?.inboundValue ?? 0),
    income: roundMoney(row?.income ?? 0),
  };
}

/** GET /movements */
export async function listMovements(
  query: MovementQuery,
): Promise<{ items: MovementEntity[]; meta: LedgerMeta }> {
  const [{ items, meta }, totals] = await Promise.all([
    pageOfMovements(ledgerFilter(query), query.page, query.limit),
    totalsFor(query),
  ]);
  return { items, meta: { ...meta, totals } };
}

/** GET /movements/authors — only people who have written a Movement, by name. */
export async function listMovementAuthors(): Promise<MovementAuthor[]> {
  const ids = await StockMovement.distinct("createdBy");
  const users = await User.find({ _id: { $in: ids } })
    .select("displayName")
    .collation({ locale: "en", strength: 2 })
    .sort({ displayName: 1, _id: 1 });
  return users.map((user) => ({ _id: user._id.toString(), displayName: user.displayName }));
}
