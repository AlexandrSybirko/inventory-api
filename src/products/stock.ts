import { Router } from "express";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { movements, products } from "../db/schema.js";

export const stockRouter = Router();

const SCALE = 1000;
const MAX_QUANTITY = 1_000_000_000;
const MAX_COMMENT = 500;

// JSON number -> integer thousandths (ADR-0004), or null if invalid.
function toThousandths(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  if (value > MAX_QUANTITY) return null;
  const scaled = Math.round(value * SCALE);
  if (scaled < 1 || Math.abs(value * SCALE - scaled) > 1e-6) return null;
  return scaled;
}

function movementJson(m: typeof movements.$inferSelect) {
  return { ...m, quantity: m.quantity / SCALE, createdAt: m.createdAt.getTime() };
}

stockRouter.post("/products/:id/receipts", (req, res) => {
  const id = Number(req.params.id);
  const product = Number.isInteger(id)
    ? db.select({ id: products.id }).from(products).where(eq(products.id, id)).get()
    : undefined;
  if (!product) {
    res.status(404).json({ error: "product not found" });
    return;
  }

  const body = req.body ?? {};
  const quantity = toThousandths(body.quantity);
  const comment = body.comment ?? null;
  if (
    quantity === null ||
    (comment !== null && (typeof comment !== "string" || comment.length > MAX_COMMENT))
  ) {
    res.status(400).json({ error: "invalid receipt" });
    return;
  }

  const [created] = db
    .insert(movements)
    .values({
      productId: id,
      kind: "receipt",
      quantity,
      comment,
      employeeId: req.employee!.id,
    })
    .returning()
    .all();
  res.status(201).json(movementJson(created!));
});

stockRouter.get("/stock", (_req, res) => {
  const total = sql<number>`coalesce(sum(case ${movements.kind} when 'receipt' then ${movements.quantity} else -${movements.quantity} end), 0)`;
  const rows = db
    .select({
      productId: products.id,
      sku: products.sku,
      name: products.name,
      unit: products.unit,
      quantity: total,
    })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .orderBy(sql`lower(${products.name})`, asc(products.id))
    .all();
  res.json(rows.map((r) => ({ ...r, quantity: r.quantity / SCALE })));
});
