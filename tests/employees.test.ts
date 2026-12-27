import { describe, expect, it } from "vitest";
import { createEmployee } from "../src/auth/employees.js";
import { db } from "../src/db/index.js";
import { employees } from "../src/db/schema.js";

describe("createEmployee", () => {
  it("creates an employee with a lowercased email and hashed password", async () => {
    await createEmployee({ email: "Ann@Example.com", name: "Ann", password: "long enough pw 1" });

    const rows = db.select().from(employees).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.email).toBe("ann@example.com");
    expect(rows[0]!.passwordHash).toMatch(/^scrypt\$/);
  });

  it("rejects a password shorter than 12 characters", async () => {
    await expect(
      createEmployee({ email: "a@example.com", name: "A", password: "short" }),
    ).rejects.toThrow(/12/);
    expect(db.select().from(employees).all()).toHaveLength(0);
  });

  it("fails on a duplicate email and changes nothing", async () => {
    await createEmployee({ email: "a@example.com", name: "A", password: "long enough pw 1" });
    await expect(
      createEmployee({ email: "A@example.com", name: "Other", password: "another long pw 2" }),
    ).rejects.toThrow(/already exists/);

    const rows = db.select().from(employees).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.name).toBe("A");
  });
});
