import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@shared/schema";

// Kết nối PostgreSQL qua DATABASE_URL (Railway inject tự động)
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : undefined,
  // Tăng lên 100 connection để chịu 500-1000 CCU
  max: 100,
  // Số connection tối thiểu luôn giữ warm (giảm latency)
  min: 5,
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 5000,
  // Tái sử dụng connection nhanh hơn
  allowExitOnIdle: false,
});

export const db = drizzle(pool, { schema });