import {
  pgTable,
  text,
  integer,
  serial,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  role: text("role")
    .default("USER")
    .notNull(),
  adminSecret: text("admin_secret"),
  googleId: text("google_id").unique(),
  resetCode: text("reset_code"),
  resetExpires: text("reset_expires"),
  resetAttempts: integer("reset_attempts").default(0).notNull(),
  createdAt: text("created_at"),
});

export const mods = pgTable("mods", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  version: text("version").notNull(),
  description: text("description").notNull(),
  changelog: text("changelog"),
  imageUrl: text("image_url").notNull(),
  galleryImages: text("gallery_images"),
  fileUrl: text("file_url").notNull(),
  createdAt: text("created_at"),
});

export const fusions = pgTable("fusions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  recipe: text("recipe").notNull(),
  ability: text("ability").notNull(),
  imageUrl: text("image_url").notNull(),
  galleryImages: text("gallery_images"),
  fileUrl: text("file_url"),
  videoUrl: text("video_url"),
  ingredient1Image: text("ingredient1_image"),
  ingredient2Image: text("ingredient2_image"),
  hp: text("hp"),
  damage: text("damage"),
  range: text("range"),
  createdAt: text("created_at"),
});


export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  thumbnailUrl: text("thumbnail_url").notNull(),
  youtubeUrl: text("youtube_url").notNull(),
  downloadUrl: text("download_url"),
  description: text("description"),
  createdAt: text("created_at"),
});

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  imageUrl: text("image_url"),
  linkUrl: text("link_url"),
  order: integer("order"),
});

export const categoryItems = pgTable("category_items", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  imageUrl: text("image_url"),
  fileUrl: text("file_url"),
  createdAt: text("created_at"),
}, (table) => {
  return {
    categoryIdIdx: index("category_id_idx").on(table.categoryId),
  };
});

export const contributions = pgTable("contributions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  type: text("type").notNull(),
  status: text("status").default("PENDING").notNull(),
  adminNotes: text("admin_notes"),
  createdAt: text("created_at"),
}, (table) => {
  return {
    userIdIdx: index("user_id_idx").on(table.userId),
    statusIdx: index("contribution_status_idx").on(table.status),
  };
});

export const comments = pgTable("comments", {
  id: serial("id").primaryKey(),
  entityId: integer("entity_id").notNull(),
  entityType: text("entity_type").notNull(),
  username: text("username").notNull(),
  content: text("content").notNull(),
  rating: integer("rating"),
  createdAt: text("created_at"),
}, (table) => {
  return {
    entityIdx: index("entity_idx").on(table.entityType, table.entityId),
  };
});

// Base insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  role: true,
});
export const insertModSchema = createInsertSchema(mods).omit({
  id: true,
  createdAt: true,
});
export const insertFusionSchema = createInsertSchema(fusions).omit({
  id: true,
  createdAt: true,
});
export const insertVideoSchema = createInsertSchema(videos).omit({
  id: true,
  createdAt: true,
});
export const insertCategorySchema = createInsertSchema(categories).omit({
  id: true,
});
export const insertCategoryItemSchema = createInsertSchema(categoryItems).omit({
  id: true,
  createdAt: true,
});
export const insertContributionSchema = createInsertSchema(contributions).omit({
  id: true,
  createdAt: true,
  status: true,
  adminNotes: true,
  userId: true,
});
export const insertCommentSchema = createInsertSchema(comments).omit({
  id: true,
  createdAt: true,
});

export const videosRelations = relations(videos, ({ many }) => ({
  comments: many(comments),
}));

export const bannedIps = pgTable("banned_ips", {
  id: serial("id").primaryKey(),
  ip: text("ip").notNull().unique(),
  reason: text("reason").notNull(),
  violationCount: integer("violation_count").default(1).notNull(),
  expiresAt: text("expires_at"), // Store unix timestamp as string, null means permanent
  createdAt: text("created_at"),
});

export const insertBannedIpSchema = createInsertSchema(bannedIps).omit({
  id: true,
  createdAt: true,
});

// ─── Auto Tasks (Telegram Bot) ──────────────────────────────
export const autoTasks = pgTable("auto_tasks", {
  id: serial("id").primaryKey(),
  telegramMessageId: integer("telegram_message_id"),
  sourceGroup: text("source_group"),
  filename: text("filename").notNull(),
  fileSize: integer("file_size"),
  status: text("status")
    .default("pending")
    .notNull(),
  errorMessage: text("error_message"),
  parsedData: text("parsed_data"), // JSON string from AI
  resultType: text("result_type"),
  resultId: integer("result_id"), // ID of created mod/fusion
  createdAt: text("created_at"),
  completedAt: text("completed_at"),
});

export const insertAutoTaskSchema = createInsertSchema(autoTasks).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

// ─── Drive Files (Google Drive Storage) ─────────────────────
export const driveFiles = pgTable("drive_files", {
  id: serial("id").primaryKey(),
  driveFileId: text("drive_file_id"),               // ID file trên Google Drive
  driveFolderId: text("drive_folder_id"),            // ID folder trên Drive
  driveLink: text("drive_link"),                     // Link tải trực tiếp
  fileName: text("file_name").notNull(),             // Tên file gốc
  fileSize: integer("file_size"),                    // Dung lượng (bytes)
  status: text("status").default("uploading").notNull(),
  errorMessage: text("error_message"),
  telegramFileId: text("telegram_file_id"),          // Unique ID file trên Telegram (để re-upload)
  telegramChatId: text("telegram_chat_id"),          // Chat ID gốc
  telegramMessageId: integer("telegram_message_id"), // Message ID gốc
  sourceGroup: text("source_group"),                 // Nhóm Telegram gốc
  entityType: text("entity_type"),
  entityId: integer("entity_id"),                    // ID của mod/fusion tương ứng
  downloadCount: integer("download_count").default(0),
  lastDownloadedAt: text("last_downloaded_at"),      // Lần tải cuối
  createdAt: text("created_at"),
  expiredAt: text("expired_at"),                     // Ngày bị xóa khỏi Drive
});

export const insertDriveFileSchema = createInsertSchema(driveFiles).omit({
  id: true,
  createdAt: true,
  expiredAt: true,
  downloadCount: true,
  lastDownloadedAt: true,
});

// Table types
export type User = typeof users.$inferSelect;
export type Mod = typeof mods.$inferSelect;
export type Fusion = typeof fusions.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type CategoryItem = typeof categoryItems.$inferSelect;
export type Setting = typeof settings.$inferSelect;
export type Contribution = typeof contributions.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type BannedIp = typeof bannedIps.$inferSelect;
export type AutoTask = typeof autoTasks.$inferSelect;
export type DriveFile = typeof driveFiles.$inferSelect;

// Insert types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertMod = z.infer<typeof insertModSchema>;
export type InsertFusion = z.infer<typeof insertFusionSchema>;
export type InsertVideo = z.infer<typeof insertVideoSchema>;
export type InsertCategory = z.infer<typeof insertCategorySchema>;
export type InsertCategoryItem = z.infer<typeof insertCategoryItemSchema>;
export type InsertContribution = z.infer<typeof insertContributionSchema>;
export type InsertComment = z.infer<typeof insertCommentSchema>;
export type InsertAutoTask = z.infer<typeof insertAutoTaskSchema>;
export type InsertDriveFile = z.infer<typeof insertDriveFileSchema>;

// Explicit API contract types
export type LoginRequest = {
  email: string;
  password: string;
};

export type CreateModRequest = InsertMod;
export type UpdateModRequest = Partial<InsertMod>;
export type ModResponse = Mod;
export type ModsListResponse = Mod[];

export type CreateFusionRequest = InsertFusion;
export type UpdateFusionRequest = Partial<InsertFusion>;
export type FusionResponse = Fusion;
export type FusionsListResponse = Fusion[];

export type CreateVideoRequest = InsertVideo;
export type UpdateVideoRequest = Partial<InsertVideo>;
export type VideoResponse = Video;
export type VideosListResponse = Video[];

export type UploadResponse = {
  url: string;
};
