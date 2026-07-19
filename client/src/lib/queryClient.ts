import { QueryClient, QueryFunction } from "@tanstack/react-query";

/**
 * Read CSRF token from cookie for state-changing requests.
 */
function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    // Parse message from JSON body if available
    let message = res.statusText;
    let locked = false;
    let requireCaptcha = false;
    let lockMinutes = 0;

    try {
      const body = await res.json();
      if (body.message) message = body.message;
      if (body.locked) locked = body.locked;
      if (body.requireCaptcha) requireCaptcha = body.requireCaptcha;
      if (body.lockMinutes) lockMinutes = body.lockMinutes;
    } catch {
      // Body wasn't JSON, use status text
      try {
        message = (await res.text()) || res.statusText;
      } catch { /* empty */ }
    }

    const err = new Error(String(message));
    (err as any).status = res.status;
    (err as any).locked = locked;
    (err as any).lockMinutes = lockMinutes;
    (err as any).requireCaptcha = requireCaptcha;

    if (res.status === 503) {
      window.location.reload();
      return;
    }

    // Default global handling for locked IP
    if (locked) {
      window.dispatchEvent(new CustomEvent("bruteforce_locked", { detail: { message } }));
    }

    throw err;
  }
}

/**
 * API request helper with:
 * - Auto CSRF token injection
 * - AbortController support for request cancellation
 * - Credentials always included
 */
export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
  signal?: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = {};

  if (data) {
    headers["Content-Type"] = "application/json";
  }

  // Attach CSRF token for state-changing requests
  if (method !== "GET" && method !== "HEAD") {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
    signal,
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";

export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey, signal }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
      signal, // TanStack Query auto-cancels on unmount
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

// ─── Cache TTL configuration ────────────────────────────────
// Differentiated stale times for different data types
export const STALE_TIMES = {
  /** Static lists that change infrequently (mods, fusions) */
  STATIC: 3 * 60 * 1000, // 3 minutes
  /** Dynamic content (comments, notifications) */
  DYNAMIC: 30 * 1000, // 30 seconds
  /** User session data */
  USER: 0, // Always refetch
  /** Categories (rarely change) */
  CATEGORIES: 5 * 60 * 1000, // 5 minutes
} as const;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: STALE_TIMES.STATIC,
      retry: (failureCount, error) => {
        // Don't retry on rate limit or auth errors
        const status = (error as any)?.status;
        if (status === 429 || status === 401 || status === 403) return false;
        return failureCount < 2;
      },
      gcTime: 10 * 60 * 1000, // Keep unused data for 10 min
    },
    mutations: {
      retry: false,
    },
  },
});
