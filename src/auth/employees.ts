import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { employees } from "../db/schema.js";
import { hashPassword } from "./passwords.js";

export const MIN_PASSWORD_LENGTH = 12;

export async function createEmployee(input: {
  email: string;
  name: string;
  password: string;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error("email is required");
  if (!input.name.trim()) throw new Error("name is required");
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (db.select().from(employees).where(eq(employees.email, email)).get()) {
    throw new Error(`employee with email ${email} already exists`);
  }
  db.insert(employees)
    .values({
      email,
      name: input.name.trim(),
      passwordHash: await hashPassword(input.password),
    })
    .run();
}
