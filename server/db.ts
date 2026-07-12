import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@shared/schema";

// Kết nối PostgreSQL qua DATABASE_URL (Railway inject tự động)
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : undefined,
  max: 25,
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 8000,
});

export const db = drizzle(pool, { schema });