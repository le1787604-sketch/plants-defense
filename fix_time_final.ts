import Database from 'better-sqlite3';

const db = new Database('sqlite.db');
const tables = ['users', 'mods', 'fusions', 'videos', 'category_items', 'contributions'];

console.log('--- Bắt đầu sửa dữ liệu thời gian (Triệt để) ---');

tables.forEach(t => {
  try {
    // Nếu > 10 tỷ, nghĩa là đang ở Mili-giây (ms).
    // Drizzle-SQLite mode:timestamp CẦN Giây (s) trong DB.
    // Nên ta phải chia cho 1000.
    const res = db.prepare(`UPDATE ${t} SET created_at = created_at / 1000 WHERE created_at > 10000000000`).run();
    console.log(`✅ Bảng [${t}]: Đã chuyển ${res.changes} bản ghi từ ms -> s.`);
  } catch (e) {
    console.error(`❌ Lỗi [${t}]:`, e.message);
  }
});

console.log('--- Hoàn tất ---');
process.exit(0);
