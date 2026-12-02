// Intentionally empty by default.
// Add Drizzle tables here when the site actually needs a database.
// See examples/d1/db/schema.ts for an opt-in example.
export {};

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const demoWorkspaces = sqliteTable("demo_workspaces", {
  workspaceId: text("workspace_id").primaryKey(),
  content: text("content").notNull(),
  revision: integer("revision").notNull(),
  updatedAt: text("updated_at").notNull(),
  mutationId: text("mutation_id").notNull(),
  mutationHash: text("mutation_hash").notNull(),
});

export const publicSitePublication = sqliteTable("public_site_publication", {
  id: text("id").primaryKey(),
  content: text("content"),
  revision: integer("revision").notNull(),
  updatedAt: text("updated_at").notNull(),
});
