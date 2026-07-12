CREATE TABLE `auto_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`telegram_message_id` integer,
	`source_group` text,
	`filename` text NOT NULL,
	`file_size` integer,
	`status` text DEFAULT 'pending' NOT NULL,
	`error_message` text,
	`parsed_data` text,
	`result_type` text,
	`result_id` integer,
	`created_at` text,
	`completed_at` text
);
--> statement-breakpoint
CREATE TABLE `banned_ips` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ip` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `banned_ips_ip_unique` ON `banned_ips` (`ip`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`image_url` text,
	`link_url` text,
	`order` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `category_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`image_url` text,
	`file_url` text,
	`created_at` text
);
--> statement-breakpoint
CREATE TABLE `comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity_id` integer NOT NULL,
	`entity_type` text NOT NULL,
	`username` text NOT NULL,
	`content` text NOT NULL,
	`rating` integer,
	`created_at` text
);
--> statement-breakpoint
CREATE TABLE `contributions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`type` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`admin_notes` text,
	`created_at` text
);
--> statement-breakpoint
CREATE TABLE `drive_files` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`drive_file_id` text,
	`drive_folder_id` text,
	`drive_link` text,
	`file_name` text NOT NULL,
	`file_size` integer,
	`status` text DEFAULT 'uploading' NOT NULL,
	`error_message` text,
	`telegram_file_id` text,
	`telegram_chat_id` text,
	`telegram_message_id` integer,
	`source_group` text,
	`entity_type` text,
	`entity_id` integer,
	`download_count` integer DEFAULT 0,
	`last_downloaded_at` text,
	`created_at` text,
	`expired_at` text
);
--> statement-breakpoint
CREATE TABLE `fusions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`recipe` text NOT NULL,
	`ability` text NOT NULL,
	`image_url` text NOT NULL,
	`gallery_images` text,
	`file_url` text,
	`video_url` text,
	`created_at` text
);
--> statement-breakpoint
CREATE TABLE `mods` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`version` text NOT NULL,
	`description` text NOT NULL,
	`changelog` text,
	`image_url` text NOT NULL,
	`gallery_images` text,
	`file_url` text NOT NULL,
	`created_at` text
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `settings_key_unique` ON `settings` (`key`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`role` text DEFAULT 'USER' NOT NULL,
	`admin_secret` text,
	`created_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `videos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`thumbnail_url` text NOT NULL,
	`youtube_url` text NOT NULL,
	`download_url` text,
	`description` text,
	`created_at` text
);
