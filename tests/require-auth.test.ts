import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";

type Layer = {
  route?: { path: string; methods: Record<string, boolean> };
  handle?: { stack?: Layer[] };
};

// Routers are mounted at "/", so route paths are already complete.
function collectRoutes(stack: Layer[]): { method: string; path: string }[] {
  return stack.flatMap((layer) => {
    if (layer.route) {
      return Object.keys(layer.route.methods).map((method) => ({
        method,
        path: layer.route!.path,
      }));
    }
    return layer.handle?.stack ? collectRoutes(layer.handle.stack) : [];
  });
}

const PUBLIC = ["get /health", "post /auth/login"];
const routes = collectRoutes((app as unknown as { router: { stack: Layer[] } }).router.stack);

describe("authentication by default", () => {
  it("registers the Public endpoints", () => {
    const keys = routes.map((r) => `${r.method} ${r.path}`);
    for (const p of PUBLIC) expect(keys).toContain(p);
  });

  it("returns 401 without a cookie for every registered route except Public endpoints", async () => {
    const protectedRoutes = routes.filter((r) => !PUBLIC.includes(`${r.method} ${r.path}`));
    expect(protectedRoutes.length).toBeGreaterThan(0);
    for (const { method, path } of protectedRoutes) {
      const res = await (request(app) as any)[method](path.replace(/:\w+/g, "1"));
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it("returns 401 for unknown paths without a cookie", async () => {
    expect((await request(app).get("/nope")).status).toBe(401);
    expect((await request(app).post("/nope/deeper")).status).toBe(401);
  });

  it("keeps GET /health available without a cookie", async () => {
    expect((await request(app).get("/health")).status).toBe(200);
  });

  it("protects a route added after requireAuth without extra code", async () => {
    app.get("/__probe", (_req, res) => void res.json({ ok: true }));
    expect((await request(app).get("/__probe")).status).toBe(401);
  });
});
