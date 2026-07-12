import Database from "better-sqlite3";
const db = new Database("sqlite.db");

// Get all ready drive files
const rows = db.prepare("SELECT id, drive_file_id, drive_folder_id, drive_link, file_name, status FROM drive_files WHERE status = 'ready'").all();
console.log("Ready drive files:", JSON.stringify(rows, null, 2));

// Fix old drive_link format: change from uc?export=download to folder link
for (const row of rows as any[]) {
  if (row.drive_link && row.drive_link.includes("uc?export=download") && row.drive_folder_id) {
    const newLink = `https://drive.google.com/drive/folders/${row.drive_folder_id}?usp=sharing`;
    db.prepare("UPDATE drive_files SET drive_link = ? WHERE id = ?").run(newLink, row.id);
    console.log(`Updated drive_files[${row.id}]: ${row.drive_link} -> ${newLink}`);
  }
}

console.log("Done!");
