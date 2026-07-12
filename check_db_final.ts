import Database from 'better-sqlite3';

const db = new Database('sqlite.db');
const rows = db.prepare('SELECT id, created_at, typeof(created_at) as t FROM contributions').all();

console.log('--- Kiểm tra dữ liệu Contribution ---');
console.log('Tổng số bản ghi:', rows.length);

const types = {};
rows.forEach(r => {
  types[r.t] = (types[r.t] || 0) + 1;
});
console.log('Kiểu dữ liệu:', types);

if (rows.length > 0) {
  console.log('Bản ghi mới nhất:', rows[rows.length - 1]);
}

process.exit(0);
