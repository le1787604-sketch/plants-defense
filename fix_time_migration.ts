import Database from 'better-sqlite3';

const db = new Database('sqlite.db');
const tables = ['users', 'mods', 'fusions', 'videos', 'category_items', 'contributions'];

console.log('--- Bắt đầu quét và sửa dữ liệu thời gian ---');

tables.forEach(t => {
  try {
    // 58231 năm tương ứng với timestamp khoảng 1.7e15 (ms)
    // Nếu dữ liệu > 1e13 (năm 2286+), chúng ta thực hiện chia cho 1000
    const res = db.prepare(`UPDATE ${t} SET created_at = created_at / 1000 WHERE created_at > 10000000000000`).run();
    if (res.changes > 0) {
      console.log(`✅ Đã sửa ${res.changes} bản ghi trong bảng [${t}] (năm 58231 -> 2026)`);
    } else {
      console.log(`ℹ️ Bảng [${t}]: Không có dữ liệu sai cần sửa.`);
    }
  } catch (e) {
    console.error(`❌ Lỗi khi xử lý bảng [${t}]:`, e.message);
  }
});

console.log('--- Hoàn tất vá dữ liệu ---');
process.exit(0);
