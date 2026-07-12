import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type { CreateModRequest, UpdateModRequest } from "@shared/schema";
import { z } from "zod";

function parseWithLogging<T>(schema: z.ZodSchema<T>, data: unknown, label: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`[Zod] ${label} validation failed:`, result.error.format());
    throw result.error;
  }
  return result.data;
}

export function useMods() {
  return useQuery({
    queryKey: [api.mods.list.path],
    queryFn: async () => {
      const res = await fetch(api.mods.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch mods");
      return parseWithLogging(api.mods.list.responses[200], await res.json(), "mods.list[200]");
    },
  });
}

export function usePaginatedMods(page: number, limit: number) {
  return useQuery({
    queryKey: [api.mods.list.path, page, limit],
    queryFn: async () => {
      const url = `${api.mods.list.path}?page=${page}&limit=${limit}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch paginated mods");
      return await res.json() as { data: any[], total: number };
    },
  });
}

export function useMod(id: number) {
  return useQuery({
    queryKey: [api.mods.get.path, id],
    queryFn: async () => {
      const url = buildUrl(api.mods.get.path, { id });
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch mod");
      return parseWithLogging(api.mods.get.responses[200], await res.json(), "mods.get[200]");
    },
  });
}

export function useCreateMod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateModRequest) => {
      const validated = api.mods.create.input.parse(data);
      const res = await fetch(api.mods.create.path, {
        method: api.mods.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 400) {
        const err = parseWithLogging(api.mods.create.responses[400], await res.json(), "mods.create[400]");
        throw new Error(err.message);
      }
      if (res.status === 401) {
        const err = parseWithLogging(api.mods.create.responses[401], await res.json(), "mods.create[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.mods.create.responses[403], await res.json(), "mods.create[403]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to create mod");
      return parseWithLogging(api.mods.create.responses[201], await res.json(), "mods.create[201]");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.mods.list.path] }),
  });
}

export function useUpdateMod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: UpdateModRequest }) => {
      const validated = api.mods.update.input.parse(updates);
      const url = buildUrl(api.mods.update.path, { id });
      const res = await fetch(url, {
        method: api.mods.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 400) {
        const err = parseWithLogging(api.mods.update.responses[400], await res.json(), "mods.update[400]");
        throw new Error(err.message);
      }
      if (res.status === 401) {
        const err = parseWithLogging(api.mods.update.responses[401], await res.json(), "mods.update[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.mods.update.responses[403], await res.json(), "mods.update[403]");
        throw new Error(err.message);
      }
      if (res.status === 404) {
        const err = parseWithLogging(api.mods.update.responses[404], await res.json(), "mods.update[404]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to update mod");
      return parseWithLogging(api.mods.update.responses[200], await res.json(), "mods.update[200]");
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: [api.mods.list.path] });
      qc.invalidateQueries({ queryKey: [api.mods.get.path, vars.id] });
    },
  });
}

export function useDeleteMod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.mods.delete.path, { id });
      const res = await fetch(url, { method: api.mods.delete.method, credentials: "include" });
      if (res.status === 401) {
        const err = parseWithLogging(api.mods.delete.responses[401], await res.json(), "mods.delete[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.mods.delete.responses[403], await res.json(), "mods.delete[403]");
        throw new Error(err.message);
      }
      if (res.status === 404) {
        const err = parseWithLogging(api.mods.delete.responses[404], await res.json(), "mods.delete[404]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to delete mod");
      return;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.mods.list.path] }),
  });
}
