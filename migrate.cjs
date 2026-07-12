const Database = require('better-sqlite3');
const db = new Database('sqlite.db');

try {
  db.exec('ALTER TABLE users ADD COLUMN admin_secret TEXT;');
} catch (e) {
  console.log('admin_secret probably already exists', e.message);
}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS banned_ips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip TEXT NOT NULL UNIQUE,
      reason TEXT NOT NULL,
      created_at TEXT
    );
  `);
} catch (e) {
  console.log('Error creating banned_ips', e.message);
}

console.log('DB migrated successfully');
