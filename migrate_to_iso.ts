import Database from 'better-sqlite3';

const db = new Database('sqlite.db');
const tables = ['users', 'mods', 'fusions', 'videos', 'category_items', 'contributions'];

console.log('--- Bắt đầu chuyển đổi dữ liệu sang định dạng ISO String ---');

tables.forEach(t => {
  try {
    const rows = db.prepare(`SELECT id, created_at FROM ${t}`).all();
    let count = 0;
    
    const updateStmt = db.prepare(`UPDATE ${t} SET created_at = ? WHERE id = ?`);
    
    db.transaction((data) => {
      for (const row of data) {
        if (!row.created_at) continue;
        
        let timestamp = Number(row.created_at);
        // Nếu là số và > 0
        if (!isNaN(timestamp) && timestamp > 0) {
          // Nếu < 10 tỷ, nghĩa là đang ở đơn vị Giây (s), cần nhân 1000
          if (timestamp < 10000000000) {
            timestamp *= 1000;
          }
          
          const isoString = new Date(timestamp).toISOString();
          updateStmt.run(isoString, row.id);
          count++;
        }
      }
    })(rows);
    
    console.log(`✅ Bảng [${t}]: Đã chuyển đổi ${count} bản ghi sang ISO String.`);
  } catch (e) {
    console.error(`❌ Lỗi tại bảng [${t}]:`, e.message);
  }
});

console.log('--- Hoàn tất chuyển đổi ---');
process.exit(0);
