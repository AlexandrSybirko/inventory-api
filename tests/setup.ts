import { beforeAll, beforeEach } from "vitest";
import { db, runMigrations } from "../src/db/index.js";
import { employees, movements, products, sessions } from "../src/db/schema.js";

beforeAll(() => {
  runMigrations();
});

beforeEach(() => {
  db.delete(movements).run();
  db.delete(products).run();
  db.delete(sessions).run();
  db.delete(employees).run();
});
