import { Router, type Request } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { employees } from "../db/schema.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import {
  SESSION_TTL_SECONDS,
  createSession,
  deleteExpiredSessions,
  findEmployeeByToken,
} from "./sessions.js";

export const SESSION_COOKIE = "session";

// Used so unknown emails cost the same as wrong passwords.
const dummyHash = await hashPassword("dummy-password-for-timing");

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(401).json({ error: "invalid credentials" });
    return;
  }

  const employee = db
    .select()
    .from(employees)
    .where(eq(employees.email, email.trim().toLowerCase()))
    .get();
  const ok = await verifyPassword(password, employee?.passwordHash ?? dummyHash);
  if (!employee || !ok) {
    res.status(401).json({ error: "invalid credentials" });
    return;
  }

  deleteExpiredSessions();
  const token = createSession(employee.id);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS * 1000,
    secure: process.env.NODE_ENV === "production",
  });
  res.json({ id: employee.id, email: employee.email, name: employee.name });
});

authRouter.get("/me", (req, res) => {
  const token = readCookie(req, SESSION_COOKIE);
  const employee = token ? findEmployeeByToken(token) : undefined;
  if (!employee) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  res.json(employee);
});
