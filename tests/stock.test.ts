import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { hashPassword } from "../src/auth/passwords.js";
import { db } from "../src/db/index.js";
import { employees } from "../src/db/schema.js";

const PASSWORD = "correct horse battery";

async function loggedIn() {
  const [emp] = await db
    .insert(employees)
    .values({ email: "ann@example.com", name: "Ann", passwordHash: await hashPassword(PASSWORD) })
    .returning();
  const res = await request(app)
    .post("/auth/login")
    .send({ email: "ann@example.com", password: PASSWORD });
  const cookie = (res.headers["set-cookie"] as unknown as string[])[0]!.split(";")[0]!;
  return {
    employeeId: emp!.id,
    post: (path: string) => request(app).post(path).set("Cookie", cookie),
    get: (path: string) => request(app).get(path).set("Cookie", cookie),
  };
}

async function product(api: Awaited<ReturnType<typeof loggedIn>>, name = "Bolt", sku = "BLT-1") {
  return (await api.post("/products").send({ name, sku, unit: "pcs" })).body.id as number;
}

describe("POST /products/:id/receipts", () => {
  it("records a Receipt and returns the Movement with the Employee from the Session", async () => {
    const api = await loggedIn();
    const id = await product(api);
    const res = await api
      .post(`/products/${id}/receipts`)
      .send({ quantity: 2.5, comment: "delivery", employeeId: 999 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      productId: id,
      kind: "receipt",
      quantity: 2.5,
      comment: "delivery",
      employeeId: api.employeeId,
    });
    expect(typeof res.body.id).toBe("number");
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
  });

  it("allows a missing comment", async () => {
    const api = await loggedIn();
    const id = await product(api);
    const res = await api.post(`/products/${id}/receipts`).send({ quantity: 1 });
    expect(res.status).toBe(201);
    expect(res.body.comment).toBeNull();
  });

  it.each([
    ["missing body", undefined],
    ["zero", { quantity: 0 }],
    ["negative", { quantity: -1 }],
    ["string", { quantity: "5" }],
    ["null", { quantity: null }],
    ["over 3 decimals", { quantity: 0.0001 }],
    ["too large", { quantity: 1e15 }],
    ["comment over 500", { quantity: 1, comment: "c".repeat(501) }],
    ["non-string comment", { quantity: 1, comment: 5 }],
  ])("gives 400 for %s", async (_label, body) => {
    const api = await loggedIn();
    const id = await product(api);
    expect((await api.post(`/products/${id}/receipts`).send(body as object)).status).toBe(400);
    expect((await api.get("/stock")).body[0].quantity).toBe(0);
  });

  it("accepts 3 decimals and a 500-character comment", async () => {
    const api = await loggedIn();
    const id = await product(api);
    const res = await api
      .post(`/products/${id}/receipts`)
      .send({ quantity: 0.001, comment: "c".repeat(500) });
    expect(res.status).toBe(201);
  });

  it("gives 404 for an unknown or malformed Product", async () => {
    const api = await loggedIn();
    expect((await api.post("/products/12345/receipts").send({ quantity: 1 })).status).toBe(404);
    expect((await api.post("/products/abc/receipts").send({ quantity: 1 })).status).toBe(404);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).post("/products/1/receipts").send({ quantity: 1 })).status).toBe(401);
  });
});

describe("GET /stock", () => {
  it("lists every Product sorted by name ignoring case, including zero Stock", async () => {
    const api = await loggedIn();
    const b = await product(api, "bolt", "B");
    await product(api, "Nut", "N");
    await product(api, "Anchor", "A");
    await api.post(`/products/${b}/receipts`).send({ quantity: 3 });

    const res = await api.get("/stock");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { productId: expect.any(Number), sku: "A", name: "Anchor", unit: "pcs", quantity: 0 },
      { productId: b, sku: "B", name: "bolt", unit: "pcs", quantity: 3 },
      { productId: expect.any(Number), sku: "N", name: "Nut", unit: "pcs", quantity: 0 },
    ]);
  });

  it("sums fractional Receipts exactly", async () => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 2.5 });
    await api.post(`/products/${id}/receipts`).send({ quantity: 0.1 });
    expect((await api.get("/stock")).body[0].quantity).toBe(2.6);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).get("/stock")).status).toBe(401);
  });
});

describe("POST /products/:id/write-offs", () => {
  it("records a Write-off, reduces Stock, and takes the Employee from the Session", async () => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 5 });
    const res = await api
      .post(`/products/${id}/write-offs`)
      .send({ quantity: 2, comment: "damaged", employeeId: 999 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      productId: id,
      kind: "writeoff",
      quantity: 2,
      comment: "damaged",
      employeeId: api.employeeId,
    });
    expect((await api.get("/stock")).body[0].quantity).toBe(3);
  });

  it("gives 409 with the current Stock when larger than Stock, recording nothing", async () => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 2 });
    const res = await api.post(`/products/${id}/write-offs`).send({ quantity: 2.001 });

    expect(res.status).toBe(409);
    expect(res.body.stock).toBe(2);
    expect((await api.get("/stock")).body[0].quantity).toBe(2);
  });

  it("accepts a Write-off of exactly the Stock, leaving zero", async () => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 4 });
    expect((await api.post(`/products/${id}/write-offs`).send({ quantity: 4 })).status).toBe(201);
    expect((await api.get("/stock")).body[0].quantity).toBe(0);
  });

  it("gives 409 for a Product with no Receipts", async () => {
    const api = await loggedIn();
    const id = await product(api);
    const res = await api.post(`/products/${id}/write-offs`).send({ quantity: 1 });
    expect(res.status).toBe(409);
    expect(res.body.stock).toBe(0);
  });

  it("handles fractions exactly (1.2 + 1.3 - 2.5 = 0)", async () => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 1.2 });
    await api.post(`/products/${id}/receipts`).send({ quantity: 1.3 });
    expect((await api.post(`/products/${id}/write-offs`).send({ quantity: 2.5 })).status).toBe(201);
    expect((await api.get("/stock")).body[0].quantity).toBe(0);
  });

  it.each([
    ["missing body", undefined],
    ["zero", { quantity: 0 }],
    ["negative", { quantity: -1 }],
    ["string", { quantity: "1" }],
    ["over 3 decimals", { quantity: 0.0001 }],
    ["comment over 500", { quantity: 1, comment: "c".repeat(501) }],
    ["non-string comment", { quantity: 1, comment: 5 }],
  ])("gives 400 for %s", async (_label, body) => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 5 });
    expect((await api.post(`/products/${id}/write-offs`).send(body as object)).status).toBe(400);
    expect((await api.get("/stock")).body[0].quantity).toBe(5);
  });

  it("gives 404 for an unknown or malformed Product", async () => {
    const api = await loggedIn();
    expect((await api.post("/products/12345/write-offs").send({ quantity: 1 })).status).toBe(404);
    expect((await api.post("/products/abc/write-offs").send({ quantity: 1 })).status).toBe(404);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).post("/products/1/write-offs").send({ quantity: 1 })).status).toBe(401);
  });
});
