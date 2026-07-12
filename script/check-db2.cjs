const Database = require('better-sqlite3');
const db = new Database('sqlite.db');

const rows = db.prepare('SELECT id, status, error_message FROM auto_tasks ORDER BY id DESC LIMIT 5').all();
console.log(JSON.stringify(rows, null, 2));
