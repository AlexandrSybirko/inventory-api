import { Router, type Request, type Response } from "express";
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

// Stock = receipts minus write-offs, in thousandths (ADR-0003).
const stockTotal = sql<number>`coalesce(sum(case ${movements.kind} when 'receipt' then ${movements.quantity} else -${movements.quantity} end), 0)`;

function movementJson(m: typeof movements.$inferSelect) {
  return { ...m, quantity: m.quantity / SCALE, createdAt: m.createdAt };
}

function recordMovement(kind: "receipt" | "writeoff") {
  const label = kind === "receipt" ? "receipt" : "write-off";
  return (req: Request, res: Response) => {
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
      res.status(400).json({ error: `invalid ${label}` });
      return;
    }

    // Stock check and insert in one transaction (ADR-0004). better-sqlite3 is
    // synchronous, so this runs atomically.
    const result = db.transaction((tx) => {
      if (kind === "writeoff") {
        const stock = tx
          .select({ total: stockTotal })
          .from(movements)
          .where(eq(movements.productId, id))
          .get()!.total;
        if (quantity > stock) return { stock, created: undefined };
      }
      const [created] = tx
        .insert(movements)
        .values({ productId: id, kind, quantity, comment, employeeId: req.employee!.id })
        .returning()
        .all();
      return { stock: undefined, created: created! };
    });

    if (result.created === undefined) {
      res.status(409).json({ error: "insufficient stock", stock: result.stock / SCALE });
      return;
    }
    res.status(201).json(movementJson(result.created));
  };
}

stockRouter.post("/products/:id/receipts", recordMovement("receipt"));
stockRouter.post("/products/:id/write-offs", recordMovement("writeoff"));

stockRouter.get("/stock", (_req, res) => {
  const rows = db
    .select({
      productId: products.id,
      sku: products.sku,
      name: products.name,
      unit: products.unit,
      quantity: stockTotal,
    })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .orderBy(sql`lower(${products.name})`, asc(products.id))
    .all();
  res.json(rows.map((r) => ({ ...r, quantity: r.quantity / SCALE })));
});
