import { Router } from "express";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { products } from "../db/schema.js";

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
  const sku = text(body.sku, 1, Number.MAX_SAFE_INTEGER, true);
  const unit = text(body.unit, 1, 20, false);
  if (name === null || sku === null || unit === null) {
    res.status(400).json({ error: "invalid product" });
    return;
  }

  const duplicate = db
    .select({ id: products.id })
    .from(products)
    .where(sql`lower(${products.sku}) = ${sku.toLowerCase()}`)
    .get();
  if (duplicate) {
    res.status(409).json({ error: "sku already exists" });
    return;
  }

  const [created] = db.insert(products).values({ name, sku, unit }).returning().all();
  res.status(201).json(created);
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
