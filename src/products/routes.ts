import { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { movements, products } from "../db/schema.js";

// Full paths, mounted at "/" (see src/auth/routes.ts).
export const productsRouter = Router();

function text(value: unknown, min: number, max: number, trim: boolean): string | null {
  if (typeof value !== "string") return null;
  const v = trim ? value.trim() : value;
  return v.length >= min && v.length <= max ? v : null;
}

productsRouter.post("/products", (req, res) => {
  const body = req.body ?? {};
  const name = text(body.name, 1, 200, true);
  // SKUs are stored normalized (trimmed, lower case) because SQLite's lower() only
  // folds ASCII, so the DB alone cannot detect "АБ-1" vs "аб-1".
  const rawSku = text(body.sku, 1, Number.MAX_SAFE_INTEGER, true);
  const sku = rawSku === null ? null : rawSku.toLowerCase();
  const unit = text(body.unit, 1, 20, false);
  if (name === null || sku === null || unit === null) {
    res.status(400).json({ error: "invalid product" });
    return;
  }

  const duplicate = db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.sku, sku))
    .get();
  if (duplicate) {
    res.status(409).json({ error: "sku already exists" });
    return;
  }

  try {
    const [created] = db.insert(products).values({ name, sku, unit }).returning().all();
    res.status(201).json(created);
  } catch (err) {
    if (err instanceof Error && "code" in err && String(err.code).startsWith("SQLITE_CONSTRAINT")) {
      res.status(409).json({ error: "sku already exists" });
      return;
    }
    throw err;
  }
});

productsRouter.get("/products", (_req, res) => {
  res.json(db.select().from(products).orderBy(asc(products.id)).all());
});

productsRouter.get("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const product = Number.isInteger(id)
    ? db.select().from(products).where(eq(products.id, id)).get()
    : undefined;
  if (!product) {
    res.status(404).json({ error: "product not found" });
    return;
  }
  res.json(product);
});

productsRouter.patch("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id)
    ? db.select().from(products).where(eq(products.id, id)).get()
    : undefined;
  if (!existing) {
    res.status(404).json({ error: "product not found" });
    return;
  }

  const body = req.body ?? {};
  const keys = Object.keys(body);
  const changes: { name?: string; unit?: string } = {};
  const name = "name" in body ? text(body.name, 1, 200, true) : undefined;
  const unit = "unit" in body ? text(body.unit, 1, 20, false) : undefined;
  if (
    keys.length === 0 ||
    keys.some((k) => k !== "name" && k !== "unit") ||
    name === null ||
    unit === null
  ) {
    res.status(400).json({ error: "invalid product" });
    return;
  }
  if (name !== undefined) changes.name = name;
  if (unit !== undefined) changes.unit = unit;

  // Check and update in one transaction so a concurrent Movement cannot slip in between.
  const updated = db.transaction((tx) => {
    if (changes.unit !== undefined && changes.unit !== existing.unit) {
      const hasMovement = tx
        .select({ id: movements.id })
        .from(movements)
        .where(eq(movements.productId, id))
        .limit(1)
        .get();
      if (hasMovement) return null;
    }
    return tx.update(products).set(changes).where(eq(products.id, id)).returning().get();
  });
  if (!updated) {
    res.status(409).json({ error: "unit cannot change once the product has movements" });
    return;
  }
  res.json(updated);
});
