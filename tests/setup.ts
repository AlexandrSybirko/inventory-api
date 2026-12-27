import { beforeAll, beforeEach } from "vitest";
import { db, runMigrations } from "../src/db/index.js";
import { employees, sessions } from "../src/db/schema.js";

beforeAll(() => {
  runMigrations();
});

beforeEach(() => {
  db.delete(sessions).run();
  db.delete(employees).run();
});
