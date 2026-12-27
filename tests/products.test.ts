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
  };
}

const valid = { name: "Bolt", sku: "BLT-1", unit: "pcs" };

describe("POST /products", () => {
  it("creates a Product and returns it", async () => {
    const api = await loggedIn();
    const res = await api.post("/products").send({ name: "  Bolt  ", sku: " BLT-1 ", unit: "pcs" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Bolt", sku: "BLT-1", unit: "pcs" });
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
    expect(res.body.map((p: { sku: string }) => p.sku)).toEqual(["BLT-1", "NUT-1"]);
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
