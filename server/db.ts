import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "@shared/schema";

export const sqlite = new Database(process.env.DB_PATH || "sqlite.db");

// ─── SQLite Production Optimizations ──────────────────────────
// Critical for handling 10k-50k concurrent users

// WAL mode — allows concurrent reads while writing
sqlite.pragma("journal_mode = WAL");

// Faster writes (NORMAL is safe enough with WAL)
sqlite.pragma("synchronous = NORMAL");

// 64MB page cache — keeps hot data in memory
sqlite.pragma("cache_size = -64000");

// Enable foreign key enforcement
sqlite.pragma("foreign_keys = ON");

// Wait up to 5s for lock instead of immediate SQLITE_BUSY
sqlite.pragma("busy_timeout = 5000");

// Memory-mapped I/O — 256MB for faster reads
sqlite.pragma("mmap_size = 268435456");

// Temporary tables in memory
sqlite.pragma("temp_store = MEMORY");

export const db = drizzle(sqlite, { schema });