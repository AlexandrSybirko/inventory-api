import express from "express";
import { requireAuth } from "./auth/middleware.js";
import { authRouter, publicAuthRouter } from "./auth/routes.js";
import { productsRouter } from "./products/routes.js";
import { stockRouter } from "./products/stock.js";

export const app = express();

app.use(express.json());

// Public endpoints (see GLOSSARY.md). Everything registered below requireAuth
// is protected automatically (ADR-0002).
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});
app.use(publicAuthRouter);

app.use(requireAuth);

app.use(authRouter);
app.use(productsRouter);
app.use(stockRouter);
