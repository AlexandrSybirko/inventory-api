import { createHash, randomBytes } from "node:crypto";
import { eq, lte } from "drizzle-orm";
import { db } from "../db/index.js";
import { employees, sessions } from "../db/schema.js";

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSession(employeeId: number): string {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  db.insert(sessions)
    .values({
      id: hashToken(token),
      employeeId,
      createdAt: new Date(now),
      expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000),
    })
    .run();
  return token;
}

export function deleteExpiredSessions(): void {
  db.delete(sessions).where(lte(sessions.expiresAt, new Date())).run();
}

export function deleteSession(token: string): void {
  db.delete(sessions).where(eq(sessions.id, hashToken(token))).run();
}

export type AuthenticatedEmployee = { id: number; email: string; name: string };

// Returns the Employee for a valid Session; deletes the row if it has expired.
export function findEmployeeByToken(token: string): AuthenticatedEmployee | undefined {
  const id = hashToken(token);
  const row = db
    .select({
      id: employees.id,
      email: employees.email,
      name: employees.name,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(eq(sessions.id, id))
    .get();
  if (!row) return undefined;
  if (row.expiresAt.getTime() <= Date.now()) {
    db.delete(sessions).where(eq(sessions.id, id)).run();
    return undefined;
  }
  return { id: row.id, email: row.email, name: row.name };
}
