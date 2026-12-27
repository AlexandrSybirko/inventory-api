import type { NextFunction, Request, Response } from "express";
import { findEmployeeByToken, type AuthenticatedEmployee } from "./sessions.js";

export const SESSION_COOKIE = "session";

declare module "express-serve-static-core" {
  interface Request {
    employee?: AuthenticatedEmployee;
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

// Mounted once in app.ts after the Public endpoints (ADR-0002).
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = readCookie(req, SESSION_COOKIE);
  const employee = token ? findEmployeeByToken(token) : undefined;
  if (!employee) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  req.employee = employee;
  next();
}
