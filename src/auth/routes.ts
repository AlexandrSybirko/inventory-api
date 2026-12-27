import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { employees } from "../db/schema.js";
import { SESSION_COOKIE, readCookie } from "./middleware.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import {
  SESSION_TTL_SECONDS,
  createSession,
  deleteExpiredSessions,
  deleteSession,
} from "./sessions.js";

// Used so unknown emails cost the same as wrong passwords.
const dummyHash = await hashPassword("dummy-password-for-timing");

// Routes use full paths and routers are mounted at "/", so the route-walking
// test can read each route's path without knowing mount prefixes.
export const publicAuthRouter = Router();
export const authRouter = Router();

publicAuthRouter.post("/auth/login", async (req, res) => {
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

authRouter.get("/auth/me", (req, res) => {
  res.json(req.employee);
});

authRouter.post("/auth/logout", (req, res) => {
  // requireAuth has already verified the cookie holds a valid token.
  deleteSession(readCookie(req, SESSION_COOKIE)!);
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
  res.status(204).end();
});
