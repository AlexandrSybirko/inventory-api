import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.js";

const url = process.env.DATABASE_URL ?? "./data/inventory.db";

if (url !== ":memory:") mkdirSync(dirname(url), { recursive: true });

export const sqlite = new Database(url);
sqlite.pragma("foreign_keys = ON");
export const db = drizzle(sqlite, { schema });

export function runMigrations(): void {
  migrate(db, { migrationsFolder: "./drizzle" });
}
