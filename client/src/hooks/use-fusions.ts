import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type { CreateFusionRequest, UpdateFusionRequest } from "@shared/schema";
import { z } from "zod";

function parseWithLogging<T>(schema: z.ZodSchema<T>, data: unknown, label: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`[Zod] ${label} validation failed:`, result.error.format());
    throw result.error;
  }
  return result.data;
}

export function useFusions() {
  return useQuery({
    queryKey: [api.fusions.list.path],
    queryFn: async () => {
      const res = await fetch(api.fusions.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch fusions");
      return parseWithLogging(api.fusions.list.responses[200], await res.json(), "fusions.list[200]");
    },
  });
}

export function usePaginatedFusions(page: number, limit: number) {
  return useQuery({
    queryKey: [api.fusions.list.path, page, limit],
    queryFn: async () => {
      const url = `${api.fusions.list.path}?page=${page}&limit=${limit}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch paginated fusions");
      return await res.json() as { data: any[], total: number };
    },
  });
}

export function useFusion(id: number) {
  return useQuery({
    queryKey: [api.fusions.get.path, id],
    queryFn: async () => {
      const url = buildUrl(api.fusions.get.path, { id });
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch fusion");
      return parseWithLogging(api.fusions.get.responses[200], await res.json(), "fusions.get[200]");
    },
  });
}

export function useCreateFusion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateFusionRequest) => {
      const validated = api.fusions.create.input.parse(data);
      const res = await fetch(api.fusions.create.path, {
        method: api.fusions.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 400) {
        const err = parseWithLogging(api.fusions.create.responses[400], await res.json(), "fusions.create[400]");
        throw new Error(err.message);
      }
      if (res.status === 401) {
        const err = parseWithLogging(api.fusions.create.responses[401], await res.json(), "fusions.create[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.fusions.create.responses[403], await res.json(), "fusions.create[403]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to create fusion");
      return parseWithLogging(api.fusions.create.responses[201], await res.json(), "fusions.create[201]");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.fusions.list.path] }),
  });
}

export function useUpdateFusion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: UpdateFusionRequest }) => {
      const validated = api.fusions.update.input.parse(updates);
      const url = buildUrl(api.fusions.update.path, { id });
      const res = await fetch(url, {
        method: api.fusions.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 400) {
        const err = parseWithLogging(api.fusions.update.responses[400], await res.json(), "fusions.update[400]");
        throw new Error(err.message);
      }
      if (res.status === 401) {
        const err = parseWithLogging(api.fusions.update.responses[401], await res.json(), "fusions.update[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.fusions.update.responses[403], await res.json(), "fusions.update[403]");
        throw new Error(err.message);
      }
      if (res.status === 404) {
        const err = parseWithLogging(api.fusions.update.responses[404], await res.json(), "fusions.update[404]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to update fusion");
      return parseWithLogging(api.fusions.update.responses[200], await res.json(), "fusions.update[200]");
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: [api.fusions.list.path] });
      qc.invalidateQueries({ queryKey: [api.fusions.get.path, vars.id] });
    },
  });
}

export function useDeleteFusion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.fusions.delete.path, { id });
      const res = await fetch(url, { method: api.fusions.delete.method, credentials: "include" });
      if (res.status === 401) {
        const err = parseWithLogging(api.fusions.delete.responses[401], await res.json(), "fusions.delete[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.fusions.delete.responses[403], await res.json(), "fusions.delete[403]");
        throw new Error(err.message);
      }
      if (res.status === 404) {
        const err = parseWithLogging(api.fusions.delete.responses[404], await res.json(), "fusions.delete[404]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to delete fusion");
      return;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.fusions.list.path] }),
  });
}
