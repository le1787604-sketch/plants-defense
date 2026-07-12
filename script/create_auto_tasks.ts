import Database from "better-sqlite3";

const db = new Database("sqlite.db");

db.exec(`
  CREATE TABLE IF NOT EXISTS auto_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_message_id INTEGER,
    source_group TEXT,
    filename TEXT NOT NULL,
    file_size INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    error_message TEXT,
    parsed_data TEXT,
    result_type TEXT,
    result_id INTEGER,
    created_at TEXT,
    completed_at TEXT
  )
`);

console.log("✅ auto_tasks table created successfully");
db.close();
