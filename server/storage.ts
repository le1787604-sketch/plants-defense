import { db, pool } from "./db";
import {
  users,
  mods,
  fusions,
  videos,
  categories,
  categoryItems,
  settings,
  contributions,
  type User,
  type InsertUser,
  type Mod,
  type InsertMod,
  type Fusion,
  type InsertFusion,
  type Video,
  type InsertVideo,
  type Category,
  type InsertCategory,
  type CategoryItem,
  type InsertCategoryItem,
  type Setting,
  type Contribution,
  type InsertContribution,
  comments,
  type Comment,
  type InsertComment,
  bannedIps,
  type BannedIp,
  autoTasks,
  type AutoTask,
  type InsertAutoTask,
  driveFiles,
  type DriveFile,
  type InsertDriveFile,
} from "@shared/schema";
import { eq, desc, asc, and, sql, lt, or, isNull } from "drizzle-orm";

import session from "express-session";
import connectPg from "connect-pg-simple";

const PgStore = connectPg(session);

export interface IStorage {
  sessionStore: session.Store;

  // Users
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser & { role?: "ADMIN" | "USER", googleId?: string | null }): Promise<User>;
  updateUser(id: number, updates: Partial<User>): Promise<User>;
  updateAdminSecret(id: number, secret: string): Promise<void>;
  countUsers(): Promise<number>;
  promoteToAdmin(email: string): Promise<boolean>;
  deleteAllUsers(): Promise<void>;

  // Security
  banIp(ip: string, reason: string): Promise<void>;
  getBannedIps(): Promise<BannedIp[]>;
  getBanStatus(ip: string): Promise<BannedIp | null>;
  unbanIp(ip: string): Promise<void>;
  unbanAllIps(): Promise<void>;

  // Mods
  getMods(page?: number, limit?: number): Promise<{ data: Mod[], total: number }>;
  getMod(id: number): Promise<Mod | undefined>;
  createMod(mod: InsertMod): Promise<Mod>;
  updateMod(id: number, mod: Partial<InsertMod>): Promise<Mod>;
  deleteMod(id: number): Promise<void>;

  // Fusions
  getFusions(page?: number, limit?: number): Promise<{ data: Fusion[], total: number }>;
  getFusion(id: number): Promise<Fusion | undefined>;
  createFusion(fusion: InsertFusion): Promise<Fusion>;
  updateFusion(id: number, fusion: Partial<InsertFusion>): Promise<Fusion>;
  deleteFusion(id: number): Promise<void>;

  // Merge Feature (Find recent post within 24h)
  findRecentEntity(type: "mod" | "fusion", title: string, version?: string): Promise<{ id: number } | undefined>;

  // Videos
  getVideos(): Promise<Video[]>;
  getVideo(id: number): Promise<Video | undefined>;
  createVideo(video: InsertVideo): Promise<Video>;
  updateVideo(id: number, video: Partial<InsertVideo>): Promise<Video>;
  deleteVideo(id: number): Promise<void>;

  // Categories
  getCategories(): Promise<Category[]>;
  createCategory(category: InsertCategory): Promise<Category>;
  updateCategory(id: number, updates: Partial<InsertCategory>): Promise<Category | undefined>;
  deleteCategory(id: number): Promise<void>;

  // Category Items
  getCategoryItems(categoryId: number): Promise<CategoryItem[]>;
  createCategoryItem(item: InsertCategoryItem): Promise<CategoryItem>;
  updateCategoryItem(id: number, updates: Partial<InsertCategoryItem>): Promise<CategoryItem | undefined>;
  deleteCategoryItem(id: number): Promise<void>;

  // Settings
  getSetting(key: string): Promise<string | undefined>;
  setSetting(key: string, value: string): Promise<void>;

  // Contributions
  createContribution(contribution: InsertContribution & { userId: number }): Promise<Contribution>;
  getContributions(): Promise<Contribution[]>;
  getUserContributions(userId: number): Promise<Contribution[]>;
  updateContributionStatus(id: number, status: "PENDING" | "APPROVED" | "REJECTED", adminNotes?: string): Promise<Contribution | undefined>;

  // Comments
  getComments(entityType: string, entityId: number): Promise<Comment[]>;
  createComment(data: InsertComment): Promise<Comment>;

  // Auto Tasks (Telegram Bot)
  getAutoTasks(limit?: number): Promise<AutoTask[]>;
  getAutoTask(id: number): Promise<AutoTask | undefined>;
  createAutoTask(task: Partial<InsertAutoTask> & { filename: string }): Promise<AutoTask>;
  updateAutoTask(id: number, updates: Partial<AutoTask>): Promise<AutoTask | undefined>;
  deleteAutoTask(id: number): Promise<void>;
  retryAutoTask(id: number): Promise<AutoTask | undefined>;

  // Drive Files
  getDriveFiles(): Promise<DriveFile[]>;
  getDriveFile(id: number): Promise<DriveFile | undefined>;
  createDriveFile(file: Partial<InsertDriveFile> & { fileName: string }): Promise<DriveFile>;
  updateDriveFile(id: number, updates: Partial<DriveFile>): Promise<DriveFile | undefined>;
  getExpiredDriveFiles(expiryDays: number): Promise<DriveFile[]>;
  incrementDownloadCount(id: number): Promise<void>;
  getDriveStorageUsed(): Promise<number>;
}

export class DatabaseStorage implements IStorage {
  sessionStore: session.Store;

  constructor() {
    this.sessionStore = new PgStore({
      pool: pool,
      createTableIfMissing: true,
    });
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(
    insertUser: InsertUser & { role?: "ADMIN" | "USER" },
  ): Promise<User> {
    const [user] = await db.insert(users).values({ ...insertUser, createdAt: new Date().toISOString() }).returning();
    return user;
  }

  async countUsers(): Promise<number> {
    const [result] = await db.select({ count: sql<number | string>`count(*)` }).from(users);
    return Number(result.count || 0);
  }

  async updateUser(id: number, updates: Partial<User>): Promise<User> {
    const [user] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async updateAdminSecret(id: number, secret: string): Promise<void> {
    await db.update(users).set({ adminSecret: secret }).where(eq(users.id, id));
  }

  async promoteToAdmin(email: string): Promise<boolean> {
    const [result] = await db.update(users)
      .set({ role: "ADMIN" })
      .where(eq(users.email, email.toLowerCase().trim()))
      .returning();
    return !!result;
  }

  async deleteAllUsers(): Promise<void> {
    await db.delete(users);
  }

  async banIp(ip: string, reason: string): Promise<void> {
    const [existing] = await db.select().from(bannedIps).where(eq(bannedIps.ip, ip));
    let nextCount = 1;
    if (existing) {
      nextCount = (existing.violationCount || 1) + 1;
    }
    
    let expiresAt: string | null = null;
    if (nextCount === 1) {
      expiresAt = (Date.now() + 5 * 60 * 1000).toString();
    } else if (nextCount === 2) {
      expiresAt = (Date.now() + 10 * 60 * 1000).toString();
    } else {
      expiresAt = null; // permanent
    }

    if (existing) {
      await db.update(bannedIps)
        .set({ violationCount: nextCount, expiresAt, reason })
        .where(eq(bannedIps.ip, ip));
    } else {
      await db.insert(bannedIps).values({ 
        ip, 
        reason, 
        violationCount: nextCount,
        expiresAt,
        createdAt: new Date().toISOString() 
      });
    }
  }

  async getBannedIps(): Promise<BannedIp[]> {
    return await db.select().from(bannedIps);
  }

  async getBanStatus(ip: string): Promise<BannedIp | null> {
    const [banned] = await db.select().from(bannedIps).where(eq(bannedIps.ip, ip));
    if (!banned) return null;
    if (banned.expiresAt) {
      const expiresTime = parseInt(banned.expiresAt, 10);
      if (Date.now() > expiresTime) {
        return null; // Expired
      }
    }
    return banned;
  }

  async unbanIp(ip: string): Promise<void> {
    await db.delete(bannedIps).where(eq(bannedIps.ip, ip));
  }

  async unbanAllIps(): Promise<void> {
    await db.delete(bannedIps);
  }

  async getMods(page?: number, limit?: number): Promise<{ data: Mod[], total: number }> {
    let query = db.select().from(mods).orderBy(desc(mods.createdAt));
    
    if (page !== undefined && limit !== undefined) {
      const offset = (page - 1) * limit;
      // @ts-ignore
      query = query.limit(limit).offset(offset);
    }
    
    const data = await query;
    const [countRes] = await db.select({ count: sql<number>`count(*)` }).from(mods);
    
    return { data, total: countRes.count };
  }

  async getMod(id: number): Promise<Mod | undefined> {
    const [mod] = await db.select().from(mods).where(eq(mods.id, id));
    return mod;
  }

  async createMod(insertMod: InsertMod): Promise<Mod> {
    const [mod] = await db.insert(mods).values({ ...insertMod, createdAt: new Date().toISOString() }).returning();
    return mod;
  }

  async updateMod(id: number, updates: Partial<InsertMod>): Promise<Mod> {
    const [updated] = await db
      .update(mods)
      .set(updates)
      .where(eq(mods.id, id))
      .returning();
    return updated;
  }

  async deleteMod(id: number): Promise<void> {
    await db.delete(mods).where(eq(mods.id, id));
  }

  async getFusions(page?: number, limit?: number): Promise<{ data: Fusion[], total: number }> {
    let query = db.select().from(fusions).orderBy(desc(fusions.createdAt));
    
    if (page !== undefined && limit !== undefined) {
      const offset = (page - 1) * limit;
      // @ts-ignore
      query = query.limit(limit).offset(offset);
    }
    
    const data = await query;
    const [countRes] = await db.select({ count: sql<number>`count(*)` }).from(fusions);
    
    return { data, total: countRes.count };
  }

  async getFusion(id: number): Promise<Fusion | undefined> {
    const [fusion] = await db.select().from(fusions).where(eq(fusions.id, id));
    return fusion;
  }

  async createFusion(insertFusion: InsertFusion): Promise<Fusion> {
    const [fusion] = await db.insert(fusions).values({ ...insertFusion, createdAt: new Date().toISOString() }).returning();
    return fusion;
  }

  async updateFusion(
    id: number,
    updates: Partial<InsertFusion>,
  ): Promise<Fusion> {
    const [updated] = await db
      .update(fusions)
      .set(updates)
      .where(eq(fusions.id, id))
      .returning();
    return updated;
  }

  async deleteFusion(id: number): Promise<void> {
    await db.delete(fusions).where(eq(fusions.id, id));
  }

  async findRecentEntity(type: "mod" | "fusion", title: string, version?: string): Promise<{ id: number } | undefined> {
    // 24 hours ago
    const timeLimit = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    if (type === "mod") {
      const [mod] = await db
        .select({ id: mods.id })
        .from(mods)
        .where(
          and(
            eq(mods.title, title),
            version ? eq(mods.version, version) : undefined,
            sql`${mods.createdAt} >= ${timeLimit}`
          )
        )
        .orderBy(desc(mods.createdAt))
        .limit(1);
      return mod;
    } else {
      const [fusion] = await db
        .select({ id: fusions.id })
        .from(fusions)
        .where(
          and(
            eq(fusions.name, title),
            sql`${fusions.createdAt} >= ${timeLimit}`
          )
        )
        .orderBy(desc(fusions.createdAt))
        .limit(1);
      return fusion;
    }
  }

  async getVideos(): Promise<Video[]> {
    return await db.select().from(videos).orderBy(desc(videos.createdAt));
  }

  async getVideo(id: number): Promise<Video | undefined> {
    const [video] = await db.select().from(videos).where(eq(videos.id, id));
    return video;
  }

  async createVideo(insertVideo: InsertVideo): Promise<Video> {
    const [video] = await db.insert(videos).values({ ...insertVideo, createdAt: new Date().toISOString() }).returning();
    return video;
  }

  async updateVideo(
    id: number,
    updates: Partial<InsertVideo>,
  ): Promise<Video> {
    const [updated] = await db
      .update(videos)
      .set(updates)
      .where(eq(videos.id, id))
      .returning();
    return updated;
  }

  async deleteVideo(id: number): Promise<void> {
    await db.delete(videos).where(eq(videos.id, id));
  }

  async getCategories(): Promise<Category[]> {
    return await db.select().from(categories).orderBy(asc(categories.order));
  }

  async createCategory(category: InsertCategory): Promise<Category> {
    const [newCategory] = await db.insert(categories).values(category).returning();
    return newCategory;
  }

  async updateCategory(id: number, updates: Partial<InsertCategory>): Promise<Category | undefined> {
    const [updated] = await db
      .update(categories)
      .set(updates)
      .where(eq(categories.id, id))
      .returning();
    return updated;
  }

  async deleteCategory(id: number): Promise<void> {
    await db.delete(categories).where(eq(categories.id, id));
  }

  async getCategoryItems(categoryId: number): Promise<CategoryItem[]> {
    return await db.select().from(categoryItems).where(eq(categoryItems.categoryId, categoryId)).orderBy(desc(categoryItems.createdAt));
  }

  async createCategoryItem(item: InsertCategoryItem): Promise<CategoryItem> {
    const [newItem] = await db.insert(categoryItems).values({ ...item, createdAt: new Date().toISOString() }).returning();
    return newItem;
  }

  async updateCategoryItem(id: number, updates: Partial<InsertCategoryItem>): Promise<CategoryItem | undefined> {
    const [updated] = await db.update(categoryItems).set(updates).where(eq(categoryItems.id, id)).returning();
    return updated;
  }

  async deleteCategoryItem(id: number): Promise<void> {
    await db.delete(categoryItems).where(eq(categoryItems.id, id));
  }

  async getSetting(key: string): Promise<string | undefined> {
    const [setting] = await db.select().from(settings).where(eq(settings.key, key));
    return setting?.value;
  }

  async setSetting(key: string, value: string): Promise<void> {
    const existing = await this.getSetting(key);
    if (existing !== undefined) {
      await db.update(settings).set({ value }).where(eq(settings.key, key));
    } else {
      await db.insert(settings).values({ key, value });
    }
  }

  // Contributions
  async createContribution(data: InsertContribution & { userId: number }): Promise<Contribution> {
    const [contribution] = await db.insert(contributions).values({ ...data, createdAt: new Date().toISOString() }).returning();
    return contribution;
  }

  async getContributions(): Promise<Contribution[]> {
    return await db.select().from(contributions).orderBy(desc(contributions.createdAt));
  }

  async getUserContributions(userId: number): Promise<Contribution[]> {
    return await db.select().from(contributions).where(eq(contributions.userId, userId)).orderBy(desc(contributions.createdAt));
  }

  async updateContributionStatus(id: number, status: "PENDING" | "APPROVED" | "REJECTED", adminNotes?: string): Promise<Contribution | undefined> {
    const [updated] = await db
      .update(contributions)
      .set({ status, ...(adminNotes !== undefined ? { adminNotes } : {}) })
      .where(eq(contributions.id, id))
      .returning();
    return updated;
  }

  // Comments
  async getComments(entityType: string, entityId: number): Promise<Comment[]> {
    return await db.select()
      .from(comments)
      .where(and(eq(comments.entityType, entityType as "MOD" | "FUSION"), eq(comments.entityId, entityId)))
      .orderBy(desc(comments.createdAt));
  }

  async createComment(data: InsertComment): Promise<Comment> {
    const [comment] = await db.insert(comments).values({ ...data, createdAt: new Date().toISOString() }).returning();
    return comment;
  }

  // ─── Auto Tasks ─────────────────────────────────────────────
  async getAutoTasks(limit = 100): Promise<AutoTask[]> {
    return await db.select().from(autoTasks).orderBy(desc(autoTasks.createdAt)).limit(limit);
  }

  async getAutoTask(id: number): Promise<AutoTask | undefined> {
    const [task] = await db.select().from(autoTasks).where(eq(autoTasks.id, id));
    return task;
  }

  async createAutoTask(task: Partial<InsertAutoTask> & { filename: string }): Promise<AutoTask> {
    const [created] = await db.insert(autoTasks).values({
      ...task,
      createdAt: new Date().toISOString(),
    }).returning();
    return created;
  }

  async updateAutoTask(id: number, updates: Partial<AutoTask>): Promise<AutoTask | undefined> {
    const completedAt = updates.status === "done" || updates.status === "error"
      ? new Date().toISOString()
      : undefined;
    const [updated] = await db.update(autoTasks).set({
      ...updates,
      ...(completedAt ? { completedAt } : {}),
    }).where(eq(autoTasks.id, id)).returning();
    return updated;
  }

  async deleteAutoTask(id: number): Promise<void> {
    await db.delete(autoTasks).where(eq(autoTasks.id, id));
  }

  async retryAutoTask(id: number): Promise<AutoTask | undefined> {
    const [updated] = await db.update(autoTasks).set({
      status: "pending",
      errorMessage: null,
      completedAt: null,
    }).where(eq(autoTasks.id, id)).returning();
    return updated;
  }

  // ─── Drive Files ────────────────────────────────────────────
  async getDriveFiles(): Promise<DriveFile[]> {
    return await db.select().from(driveFiles).orderBy(desc(driveFiles.createdAt));
  }

  async getDriveFile(id: number): Promise<DriveFile | undefined> {
    const [file] = await db.select().from(driveFiles).where(eq(driveFiles.id, id));
    return file;
  }

  async createDriveFile(file: Partial<InsertDriveFile> & { fileName: string }): Promise<DriveFile> {
    const [created] = await db.insert(driveFiles).values({
      ...file,
      createdAt: new Date().toISOString(),
    }).returning();
    return created;
  }

  async updateDriveFile(id: number, updates: Partial<DriveFile>): Promise<DriveFile | undefined> {
    const [updated] = await db.update(driveFiles).set(updates).where(eq(driveFiles.id, id)).returning();
    return updated;
  }

  async getExpiredDriveFiles(expiryDays: number): Promise<DriveFile[]> {
    const cutoff = new Date(Date.now() - expiryDays * 24 * 60 * 60 * 1000).toISOString();
    return await db.select().from(driveFiles).where(
      and(
        eq(driveFiles.status, "ready"),
        or(
          // Never downloaded AND created before cutoff
          and(isNull(driveFiles.lastDownloadedAt), lt(driveFiles.createdAt, cutoff)),
          // Last downloaded before cutoff
          lt(driveFiles.lastDownloadedAt, cutoff),
        ),
      ),
    );
  }

  async incrementDownloadCount(id: number): Promise<void> {
    await db.update(driveFiles).set({
      downloadCount: sql`${driveFiles.downloadCount} + 1`,
      lastDownloadedAt: new Date().toISOString(),
    }).where(eq(driveFiles.id, id));
  }

  async getDriveStorageUsed(): Promise<number> {
    const [result] = await db.select({
      total: sql<number>`COALESCE(SUM(${driveFiles.fileSize}), 0)`,
    }).from(driveFiles).where(eq(driveFiles.status, "ready"));
    return result.total;
  }
}

export const storage = new DatabaseStorage();
