import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import type { LoginRequest } from "@shared/schema";
import { z } from "zod";
import { STALE_TIMES } from "@/lib/queryClient";

function parseWithLogging<T>(schema: z.ZodSchema<T>, data: unknown, label: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`[Zod] ${label} validation failed:`, result.error.format());
    throw result.error;
  }
  return result.data;
}

/** Read CSRF token from cookie */
function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export function useMe() {
  return useQuery({
    queryKey: [api.auth.me.path],
    queryFn: async () => {
      const res = await fetch(api.auth.me.path, { credentials: "include" });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error("Failed to fetch user");
      return parseWithLogging(api.auth.me.responses[200], await res.json(), "auth.me[200]");
    },
    staleTime: STALE_TIMES.USER,
    retry: false,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: LoginRequest) => {
      const validated = api.auth.login.input.parse(data);
      const res = await fetch(api.auth.login.path, {
        method: api.auth.login.method,
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": getCsrfToken(),
        },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 401) {
        const err = parseWithLogging(api.auth.login.responses[401], await res.json(), "auth.login[401]");
        throw new Error(err.message);
      }
      if (res.status === 429) {
        const body = await res.json();
        throw new Error(body.message || "Quá nhiều lần thử. Vui lòng chờ.");
      }
      if (!res.ok) throw new Error("Failed to login");
      return parseWithLogging(api.auth.login.responses[200], await res.json(), "auth.login[200]");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [api.auth.me.path] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(api.auth.logout.path, {
        method: api.auth.logout.method,
        headers: {
          "X-CSRF-Token": getCsrfToken(),
        },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to logout");
      return;
    },
    onSuccess: () => {
      qc.setQueryData([api.auth.me.path], null);
      qc.invalidateQueries();
    },
  });
}
