/**
 * High-performance in-memory LRU cache.
 * Designed for 10k-50k concurrent users — serves hot data without DB hits.
 *
 * Features:
 * - TTL-based expiration
 * - LRU eviction when max size reached
 * - Pattern-based invalidation (e.g., invalidate("mods:*"))
 * - Hit/miss statistics
 * - Promise Coalescing (anti Cache Stampede): nếu 1000 người reload cùng lúc
 *   đúng khi cache hết hạn, chỉ 1 query DB được thực thi, 999 người còn lại
 *   chờ chung kết quả đó — không bao giờ bị DB quá tải.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  key: string;
}

interface CacheStats {
  hits: number;
  misses: number;
  size: number;
  maxSize: number;
  coalescedRequests: number;
}

export class MemoryCache {
  private cache = new Map<string, CacheEntry<any>>();
  private accessOrder: string[] = [];
  private hits = 0;
  private misses = 0;
  private coalescedRequests = 0;
  private cleanupInterval: ReturnType<typeof setInterval>;

  /**
   * In-flight map: key → Promise đang chạy query DB.
   * Nếu 1000 người hỏi cùng key cùng lúc, họ đều nhận được cùng 1 Promise này.
   */
  private inflight = new Map<string, Promise<any>>();

  constructor(private maxSize = 500) {
    // Cleanup expired entries every 30s
    this.cleanupInterval = setInterval(() => this.cleanupExpired(), 30_000);
    if (this.cleanupInterval.unref) this.cleanupInterval.unref();
  }

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      this.misses++;
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.removeFromAccessOrder(key);
      this.misses++;
      return null;
    }

    // Move to end of access order (most recently used)
    this.removeFromAccessOrder(key);
    this.accessOrder.push(key);
    this.hits++;

    return entry.data as T;
  }

  set<T>(key: string, data: T, ttlSeconds: number): void {
    // Evict LRU entries if at capacity
    while (this.cache.size >= this.maxSize && this.accessOrder.length > 0) {
      const lruKey = this.accessOrder.shift()!;
      this.cache.delete(lruKey);
    }

    this.cache.set(key, {
      data,
      expiresAt: Date.now() + ttlSeconds * 1000,
      key,
    });

    this.removeFromAccessOrder(key);
    this.accessOrder.push(key);
  }

  /**
   * Promise Coalescing — Chống Cache Stampede.
   *
   * Cách dùng (thay thế pattern get → fetch → set):
   *   const data = await cache.getOrSet("mods:list", 300, () => storage.getMods());
   *
   * Cơ chế hoạt động:
   * 1. Nếu cache còn hiệu lực → trả về ngay (0 DB call).
   * 2. Nếu cache hết hạn:
   *    - Request ĐẦU TIÊN: tạo Promise gọi DB, lưu vào inflight map.
   *    - Request thứ 2, 3 ... 1000 cùng key: nhận lại CÙNG Promise đó, không gọi DB thêm.
   *    - Khi Promise hoàn tất: lưu vào cache, xoá khỏi inflight map, trả kết quả cho tất cả.
   */
  async getOrSet<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    // 1. Cache hit
    const cached = this.get<T>(key);
    if (cached !== null) return cached;

    // 2. Đã có request khác đang gọi DB cho key này → chờ chung
    if (this.inflight.has(key)) {
      this.coalescedRequests++;
      return this.inflight.get(key)! as Promise<T>;
    }

    // 3. Tạo Promise mới, lưu vào inflight map
    const promise = fetcher()
      .then((data) => {
        this.set(key, data, ttlSeconds);
        this.inflight.delete(key);
        return data;
      })
      .catch((err) => {
        // Xoá khỏi inflight khi lỗi để request tiếp theo có thể thử lại
        this.inflight.delete(key);
        throw err;
      });

    this.inflight.set(key, promise);
    return promise;
  }

  /** Invalidate all keys matching a prefix (e.g., "mods" invalidates "mods:list", "mods:1") */
  invalidate(prefix: string): number {
    let count = 0;
    const keysToDelete: string[] = [];
    this.cache.forEach((_entry, key) => {
      if (key.startsWith(prefix)) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => {
      this.cache.delete(key);
      this.removeFromAccessOrder(key);
      count++;
    });
    return count;
  }

  /** Invalidate a single key */
  delete(key: string): boolean {
    const existed = this.cache.delete(key);
    if (existed) {
      this.removeFromAccessOrder(key);
    }
    return existed;
  }

  /** Clear all cached data */
  clear(): void {
    this.cache.clear();
    this.accessOrder = [];
  }

  getStats(): CacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      size: this.cache.size,
      maxSize: this.maxSize,
      coalescedRequests: this.coalescedRequests,
    };
  }

  private removeFromAccessOrder(key: string) {
    const idx = this.accessOrder.indexOf(key);
    if (idx !== -1) this.accessOrder.splice(idx, 1);
  }

  private cleanupExpired() {
    const now = Date.now();
    const keysToDelete: string[] = [];
    this.cache.forEach((entry, key) => {
      if (now > entry.expiresAt) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => {
      this.cache.delete(key);
      this.removeFromAccessOrder(key);
    });
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    this.cache.clear();
    this.accessOrder = [];
  }
}

/** Shared cache instance — singleton for the server */
export const cache = new MemoryCache(1000);

// ─── Cache key helpers ────────────────────────────────────────
export const CacheKeys = {
  modsList: "mods:list",
  mod: (id: number) => `mods:${id}`,
  fusionsList: "fusions:list",
  fusion: (id: number) => `fusions:${id}`,
  videosList: "videos:list",
  categories: "categories:list",
  categoryItems: (catId: number) => `categories:${catId}:items`,
  search: (q: string) => `search:${q.toLowerCase().slice(0, 50)}`,
  notifications: "notifications:list",
  settings: (key: string) => `settings:${key}`,
} as const;

// ─── Cache TTLs (in seconds) ─────────────────────────────────
export const CacheTTL = {
  /** Lists that change infrequently */
  STATIC: 300,       // 5 minutes
  /** Individual items */
  ITEM: 300,         // 5 minutes
  /** Search results */
  SEARCH: 120,       // 2 minutes
  /** Settings (maintenance, servers) */
  SETTINGS: 30,      // 30 seconds
  /** short-lived */
  NOTIFICATIONS: 30, // 30 seconds
} as const;


