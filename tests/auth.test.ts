import { createHash } from "node:crypto";
import request from "supertest";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { hashPassword } from "../src/auth/passwords.js";
import { db } from "../src/db/index.js";
import { employees, sessions } from "../src/db/schema.js";

const PASSWORD = "correct horse battery";

async function seedEmployee(email = "ann@example.com") {
  const [row] = await db
    .insert(employees)
    .values({ email, name: "Ann", passwordHash: await hashPassword(PASSWORD) })
    .returning();
  return row!;
}

async function login(email = "ann@example.com", password = PASSWORD) {
  return request(app).post("/auth/login").send({ email, password });
}

function tokenFrom(res: request.Response): string {
  const cookie = (res.headers["set-cookie"] as unknown as string[])[0]!;
  return cookie.split(";")[0]!.split("=")[1]!;
}

describe("POST /auth/login", () => {
  it("returns 200 and a hardened session cookie for correct credentials", async () => {
    await seedEmployee();
    const res = await login();

    expect(res.status).toBe(200);
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0]!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=604800");
    expect(cookie).toContain("Path=/");
    expect(cookie).not.toContain("Secure");
  });

  it("gives the same 401 for a wrong password and an unknown email", async () => {
    await seedEmployee();
    const wrongPassword = await login("ann@example.com", "wrong password!!");
    const unknownEmail = await login("nobody@example.com");

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual({ error: "invalid credentials" });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it("matches the email case-insensitively", async () => {
    await seedEmployee();
    expect((await login("ANN@Example.com")).status).toBe(200);
  });

  it("stores the SHA-256 hash of the token, not the token", async () => {
    await seedEmployee();
    const token = tokenFrom(await login());

    const rows = db.select().from(sessions).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).not.toBe(token);
    expect(rows[0]!.id).toBe(createHash("sha256").update(token).digest("hex"));
  });

  it("deletes expired sessions", async () => {
    const emp = await seedEmployee();
    db.insert(sessions)
      .values({
        id: "stale",
        employeeId: emp.id,
        createdAt: new Date(Date.now() - 20_000),
        expiresAt: new Date(Date.now() - 10_000),
      })
      .run();

    await login();

    expect(db.select().from(sessions).where(eq(sessions.id, "stale")).all()).toHaveLength(0);
  });
});

describe("GET /auth/me", () => {
  it("returns id, email and name for a valid session", async () => {
    const emp = await seedEmployee();
    const token = tokenFrom(await login());

    const res = await request(app).get("/auth/me").set("Cookie", `session=${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: emp.id, email: "ann@example.com", name: "Ann" });
  });

  it("returns 401 without a cookie", async () => {
    expect((await request(app).get("/auth/me")).status).toBe(401);
  });

  it("returns 401 for an invented token", async () => {
    const res = await request(app).get("/auth/me").set("Cookie", "session=invented");
    expect(res.status).toBe(401);
  });

  it("returns 401 for an expired session and deletes its row", async () => {
    await seedEmployee();
    const token = tokenFrom(await login());
    db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).run();

    const res = await request(app).get("/auth/me").set("Cookie", `session=${token}`);

    expect(res.status).toBe(401);
    expect(db.select().from(sessions).all()).toHaveLength(0);
  });
});

describe("POST /auth/logout", () => {
  it("deletes the session row, clears the cookie and invalidates the token", async () => {
    await seedEmployee();
    const token = tokenFrom(await login());

    const res = await request(app).post("/auth/logout").set("Cookie", `session=${token}`);

    expect(res.status).toBe(204);
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0]!;
    expect(cookie).toMatch(/^session=;/);
    expect(cookie).toContain("Expires=Thu, 01 Jan 1970");
    expect(db.select().from(sessions).all()).toHaveLength(0);
    const me = await request(app).get("/auth/me").set("Cookie", `session=${token}`);
    expect(me.status).toBe(401);
  });

  it("keeps the employee's other sessions valid", async () => {
    await seedEmployee();
    const first = tokenFrom(await login());
    const second = tokenFrom(await login());

    await request(app).post("/auth/logout").set("Cookie", `session=${first}`);

    expect(db.select().from(sessions).all()).toHaveLength(1);
    const me = await request(app).get("/auth/me").set("Cookie", `session=${second}`);
    expect(me.status).toBe(200);
  });

  it("returns 401 without a valid session", async () => {
    expect((await request(app).post("/auth/logout")).status).toBe(401);
    const res = await request(app).post("/auth/logout").set("Cookie", "session=invented");
    expect(res.status).toBe(401);
  });
});
