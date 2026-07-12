const fs = require('fs');

function migrateSQLite() {
    // 1. drizzle.config.ts
    const drizzleConfig = `import { defineConfig } from "drizzle-kit";
export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "sqlite",
  dbCredentials: { url: "sqlite.db" },
});`;
    fs.writeFileSync('drizzle.config.ts', drizzleConfig);

    // 2. server/db.ts
    const dbTs = `import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "@shared/schema";
export const sqlite = new Database("sqlite.db");
export const db = drizzle(sqlite, { schema });`;
    fs.writeFileSync('server/db.ts', dbTs);

    // 3. server/storage.ts
    let storageTs = fs.readFileSync('server/storage.ts', 'utf8');
    storageTs = storageTs.replace(/import connectPg from "connect-pg-simple";/, 'import connectSqlite from "better-sqlite3-session-store";');
    storageTs = storageTs.replace(/const PostgresSessionStore = connectPg\(session\);/, 'const SqliteStore = connectSqlite(session);');
    storageTs = storageTs.replace(/new PostgresSessionStore\(\{[\s\S]*?createTableIfMissing: true,\n\s*\}\)/, 'new SqliteStore({\n      client: require("./db").sqlite,\n      expired: { clear: true, intervalMs: 900000 }\n    })');
    fs.writeFileSync('server/storage.ts', storageTs);

    // 4. shared/schema.ts
    let schemaTs = fs.readFileSync('shared/schema.ts', 'utf8');
    schemaTs = schemaTs.replace(/drizzle-orm\/pg-core/, 'drizzle-orm/sqlite-core');
    schemaTs = schemaTs.replace(/pgTable/g, 'sqliteTable');
    schemaTs = schemaTs.replace(/serial\("id"\)\.primaryKey\(\)/g, 'integer("id").primaryKey({ autoIncrement: true })');
    schemaTs = schemaTs.replace(/serial\("order"\)/g, 'integer("order")');
    schemaTs = schemaTs.replace(/serial\("category_id"\)/g, 'integer("category_id")');
    schemaTs = schemaTs.replace(/timestamp\((["'][A-Za-z_]+["'])\)/g, 'integer($1, { mode: "timestamp" })');
    schemaTs = schemaTs.replace(/serial,/g, 'integer,');
    schemaTs = schemaTs.replace(/timestamp,/g, '');
    fs.writeFileSync('shared/schema.ts', schemaTs);
}

migrateSQLite();
console.log('Migration to SQLite ready');
