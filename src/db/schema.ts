import { sqliteTable, integer } from "drizzle-orm/sqlite-core";

// Minimal placeholder so drizzle-kit has a schema to read.
// Domain tables will be added in later tickets.
export const meta = sqliteTable("meta", {
  id: integer("id").primaryKey(),
});
