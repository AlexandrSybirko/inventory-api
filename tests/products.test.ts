import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { hashPassword } from "../src/auth/passwords.js";
import { db } from "../src/db/index.js";
import { employees } from "../src/db/schema.js";

const PASSWORD = "correct horse battery";

async function loggedIn() {
  await db
    .insert(employees)
    .values({ email: "ann@example.com", name: "Ann", passwordHash: await hashPassword(PASSWORD) });
  const res = await request(app)
    .post("/auth/login")
    .send({ email: "ann@example.com", password: PASSWORD });
  const cookie = (res.headers["set-cookie"] as unknown as string[])[0]!.split(";")[0]!;
  return {
    post: (path: string) => request(app).post(path).set("Cookie", cookie),
    get: (path: string) => request(app).get(path).set("Cookie", cookie),
    patch: (path: string) => request(app).patch(path).set("Cookie", cookie),
  };
}

const valid = { name: "Bolt", sku: "BLT-1", unit: "pcs" };

describe("POST /products", () => {
  it("creates a Product and returns it", async () => {
    const api = await loggedIn();
    const res = await api.post("/products").send({ name: "  Bolt  ", sku: " BLT-1 ", unit: "pcs" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Bolt", sku: "blt-1", unit: "pcs" });
    expect(typeof res.body.id).toBe("number");
  });

  it.each([
    ["missing body", undefined],
    ["empty name", { ...valid, name: "   " }],
    ["name over 200", { ...valid, name: "a".repeat(201) }],
    ["non-string name", { ...valid, name: 5 }],
    ["empty sku", { ...valid, sku: "  " }],
    ["non-string sku", { ...valid, sku: null }],
    ["empty unit", { ...valid, unit: "" }],
    ["unit over 20", { ...valid, unit: "u".repeat(21) }],
    ["non-string unit", { ...valid, unit: 1 }],
  ])("gives 400 for %s", async (_label, body) => {
    const api = await loggedIn();
    expect((await api.post("/products").send(body as object)).status).toBe(400);
  });

  it("accepts boundary lengths", async () => {
    const api = await loggedIn();
    const res = await api
      .post("/products")
      .send({ name: "a".repeat(200), sku: "X", unit: "u".repeat(20) });
    expect(res.status).toBe(201);
  });

  it("gives 409 for a duplicate SKU ignoring case and surrounding spaces", async () => {
    const api = await loggedIn();
    await api.post("/products").send(valid);
    const res = await api.post("/products").send({ ...valid, name: "Other", sku: "  blt-1 " });
    expect(res.status).toBe(409);
    expect((await api.get("/products")).body).toHaveLength(1);
  });

  it("gives 409, not 500, for a duplicate Cyrillic SKU in a different case", async () => {
    const api = await loggedIn();
    expect((await api.post("/products").send({ ...valid, sku: "АБ-1" })).status).toBe(201);
    const res = await api.post("/products").send({ ...valid, name: "Other", sku: " аб-1 " });
    expect(res.status).toBe(409);
    expect((await api.get("/products")).body).toHaveLength(1);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).post("/products").send(valid)).status).toBe(401);
  });
});

describe("GET /products", () => {
  it("lists all Products", async () => {
    const api = await loggedIn();
    expect((await api.get("/products")).body).toEqual([]);
    await api.post("/products").send(valid);
    await api.post("/products").send({ name: "Nut", sku: "NUT-1", unit: "pcs" });

    const res = await api.get("/products");
    expect(res.status).toBe(200);
    expect(res.body.map((p: { sku: string }) => p.sku)).toEqual(["blt-1", "nut-1"]);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).get("/products")).status).toBe(401);
  });
});

describe("GET /products/:id", () => {
  it("returns one Product", async () => {
    const api = await loggedIn();
    const created = (await api.post("/products").send(valid)).body;
    const res = await api.get(`/products/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(created);
  });

  it("gives 404 for an unknown or malformed id", async () => {
    const api = await loggedIn();
    expect((await api.get("/products/9999")).status).toBe(404);
    expect((await api.get("/products/abc")).status).toBe(404);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).get("/products/1")).status).toBe(401);
  });
});

describe("PATCH /products/:id", () => {
  async function setup() {
    const api = await loggedIn();
    const created = (await api.post("/products").send(valid)).body;
    return { api, created };
  }

  it("renames a Product and changes its Unit when it has no Movements", async () => {
    const { api, created } = await setup();
    const res = await api.patch(`/products/${created.id}`).send({ name: "  Big bolt ", unit: "kg" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...created, name: "Big bolt", unit: "kg" });
    expect((await api.get(`/products/${created.id}`)).body).toEqual(res.body);
  });

  it.each([
    ["empty name", { name: "  " }],
    ["name over 200", { name: "a".repeat(201) }],
    ["non-string name", { name: 5 }],
    ["empty unit", { unit: "" }],
    ["unit over 20", { unit: "u".repeat(21) }],
    ["a SKU", { name: "X", sku: "NEW-1" }],
    ["only a SKU", { sku: "BLT-1" }],
    ["an empty body", {}],
    ["an unknown field", { colour: "red" }],
  ])("gives 400 for %s and changes nothing", async (_label, body) => {
    const { api, created } = await setup();
    expect((await api.patch(`/products/${created.id}`).send(body)).status).toBe(400);
    expect((await api.get(`/products/${created.id}`)).body).toEqual(created);
  });

  it("gives 400 for a missing body", async () => {
    const { api, created } = await setup();
    expect((await api.patch(`/products/${created.id}`)).status).toBe(400);
  });

  it("gives 409 when changing the Unit of a Product with Movements, changing nothing", async () => {
    const { api, created } = await setup();
    await api.post(`/products/${created.id}/receipts`).send({ quantity: 5 });
    const res = await api.patch(`/products/${created.id}`).send({ name: "Renamed", unit: "kg" });
    expect(res.status).toBe(409);
    expect((await api.get(`/products/${created.id}`)).body).toEqual(created);
  });

  it("renames a Product with Movements without touching Movements or Stock", async () => {
    const { api, created } = await setup();
    await api.post(`/products/${created.id}/receipts`).send({ quantity: 5 });
    const movementsBefore = (await api.get(`/products/${created.id}/movements`)).body;
    const quantityOf = async () =>
      (await api.get("/stock")).body.find((r: any) => r.productId === created.id).quantity;
    const stockBefore = await quantityOf();

    const res = await api.patch(`/products/${created.id}`).send({ name: "Renamed", unit: "pcs" });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Renamed");
    expect((await api.get(`/products/${created.id}/movements`)).body).toEqual(movementsBefore);
    expect(await quantityOf()).toEqual(stockBefore);
  });

  it("gives 404 for an unknown or malformed id", async () => {
    const { api } = await setup();
    expect((await api.patch("/products/9999").send({ name: "X" })).status).toBe(404);
    expect((await api.patch("/products/abc").send({ name: "X" })).status).toBe(404);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).patch("/products/1").send({ name: "X" })).status).toBe(401);
  });
});
