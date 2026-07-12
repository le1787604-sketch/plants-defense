import Database from "better-sqlite3";
const sqlite = new Database("sqlite.db");

const sql = `
CREATE TABLE IF NOT EXISTS \`drive_files\` (
	\`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	\`drive_file_id\` text,
	\`drive_folder_id\` text,
	\`drive_link\` text,
	\`file_name\` text NOT NULL,
	\`file_size\` integer,
	\`status\` text DEFAULT 'uploading' NOT NULL,
	\`error_message\` text,
	\`telegram_file_id\` text,
	\`telegram_chat_id\` text,
	\`telegram_message_id\` integer,
	\`source_group\` text,
	\`entity_type\` text,
	\`entity_id\` integer,
	\`download_count\` integer DEFAULT 0,
	\`last_downloaded_at\` text,
	\`created_at\` text,
	\`expired_at\` text
);
`;

try {
  sqlite.exec(sql);
  console.log("drive_files table created successfully");
} catch (error) {
  console.error("Failed to create table:", error);
}
