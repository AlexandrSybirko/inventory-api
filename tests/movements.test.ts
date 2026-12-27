import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { hashPassword } from "../src/auth/passwords.js";
import { db } from "../src/db/index.js";
import { employees } from "../src/db/schema.js";

const PASSWORD = "correct horse battery";

async function loggedIn(email = "ann@example.com", name = "Ann") {
  const [emp] = await db
    .insert(employees)
    .values({ email, name, passwordHash: await hashPassword(PASSWORD) })
    .returning();
  const res = await request(app).post("/auth/login").send({ email, password: PASSWORD });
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

describe("GET /products/:id/movements", () => {
  it("lists Movements newest first with balanceAfter, matching GET /stock", async () => {
    const api = await loggedIn();
    const id = await product(api);
    await api.post(`/products/${id}/receipts`).send({ quantity: 10, comment: "first" });
    await api.post(`/products/${id}/write-offs`).send({ quantity: 3.5 });
    await api.post(`/products/${id}/receipts`).send({ quantity: 0.25 });

    const res = await api.get(`/products/${id}/movements`);
    expect(res.status).toBe(200);
    expect(res.body.map((m: any) => [m.kind, m.quantity, m.balanceAfter])).toEqual([
      ["receipt", 0.25, 6.75],
      ["writeoff", 3.5, 6.5],
      ["receipt", 10, 10],
    ]);
    expect(res.body[2].comment).toBe("first");
    expect(res.body[1].comment).toBeNull();
    expect(new Date(res.body[0].createdAt).toISOString()).toBe(res.body[0].createdAt);
    expect(res.body[0].balanceAfter).toBe((await api.get("/stock")).body[0].quantity);
  });

  it("shows the Employee who recorded each Movement", async () => {
    const ann = await loggedIn("ann@example.com", "Ann");
    const bob = await loggedIn("bob@example.com", "Bob");
    const id = await product(ann);
    await ann.post(`/products/${id}/receipts`).send({ quantity: 5 });
    await bob.post(`/products/${id}/write-offs`).send({ quantity: 1 });

    const res = await ann.get(`/products/${id}/movements`);
    expect(res.body.map((m: any) => m.employee)).toEqual([
      { id: bob.employeeId, name: "Bob", email: "bob@example.com" },
      { id: ann.employeeId, name: "Ann", email: "ann@example.com" },
    ]);
  });

  it("ignores other Products' Movements in balanceAfter", async () => {
    const api = await loggedIn();
    const a = await product(api, "A", "A-1");
    const b = await product(api, "B", "B-1");
    await api.post(`/products/${a}/receipts`).send({ quantity: 100 });
    await api.post(`/products/${b}/receipts`).send({ quantity: 2 });
    const res = await api.get(`/products/${b}/movements`);
    expect(res.body.map((m: any) => m.balanceAfter)).toEqual([2]);
  });

  it("returns an empty list for a Product with no Movements", async () => {
    const api = await loggedIn();
    const id = await product(api);
    const res = await api.get(`/products/${id}/movements`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("gives 404 for an unknown or malformed Product id", async () => {
    const api = await loggedIn();
    expect((await api.get("/products/999/movements")).status).toBe(404);
    expect((await api.get("/products/abc/movements")).status).toBe(404);
  });

  it("gives 401 without a Session", async () => {
    expect((await request(app).get("/products/1/movements")).status).toBe(401);
  });
});
