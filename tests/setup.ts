import { beforeAll, beforeEach } from "vitest";
import { db, runMigrations } from "../src/db/index.js";
import { employees, products, sessions } from "../src/db/schema.js";

beforeAll(() => {
  runMigrations();
});

beforeEach(() => {
  db.delete(products).run();
  db.delete(sessions).run();
  db.delete(employees).run();
});
