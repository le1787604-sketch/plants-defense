import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type { CreateVideoRequest, UpdateVideoRequest } from "@shared/schema";
import { z } from "zod";

function parseWithLogging<T>(schema: z.ZodSchema<T>, data: unknown, label: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`[Zod] ${label} validation failed:`, result.error.format());
    throw result.error;
  }
  return result.data;
}

export function useVideos() {
  return useQuery({
    queryKey: [api.videos.list.path],
    queryFn: async () => {
      const res = await fetch(api.videos.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch videos");
      return parseWithLogging(api.videos.list.responses[200], await res.json(), "videos.list[200]");
    },
  });
}

export function useCreateVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateVideoRequest) => {
      const validated = api.videos.create.input.parse(data);
      const res = await fetch(api.videos.create.path, {
        method: api.videos.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 400) {
        const err = parseWithLogging(api.videos.create.responses[400], await res.json(), "videos.create[400]");
        throw new Error(err.message);
      }
      if (res.status === 401) {
        const err = parseWithLogging(api.videos.create.responses[401], await res.json(), "videos.create[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.videos.create.responses[403], await res.json(), "videos.create[403]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to create video");
      return parseWithLogging(api.videos.create.responses[201], await res.json(), "videos.create[201]");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.videos.list.path] }),
  });
}

export function useUpdateVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: UpdateVideoRequest }) => {
      const validated = api.videos.update.input.parse(updates);
      const url = buildUrl(api.videos.update.path, { id });
      const res = await fetch(url, {
        method: api.videos.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (res.status === 400) {
        const err = parseWithLogging(api.videos.update.responses[400], await res.json(), "videos.update[400]");
        throw new Error(err.message);
      }
      if (res.status === 401) {
        const err = parseWithLogging(api.videos.update.responses[401], await res.json(), "videos.update[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.videos.update.responses[403], await res.json(), "videos.update[403]");
        throw new Error(err.message);
      }
      if (res.status === 404) {
        const err = parseWithLogging(api.videos.update.responses[404], await res.json(), "videos.update[404]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to update video");
      return parseWithLogging(api.videos.update.responses[200], await res.json(), "videos.update[200]");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.videos.list.path] }),
  });
}

export function useDeleteVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.videos.delete.path, { id });
      const res = await fetch(url, { method: api.videos.delete.method, credentials: "include" });
      if (res.status === 401) {
        const err = parseWithLogging(api.videos.delete.responses[401], await res.json(), "videos.delete[401]");
        throw new Error(err.message);
      }
      if (res.status === 403) {
        const err = parseWithLogging(api.videos.delete.responses[403], await res.json(), "videos.delete[403]");
        throw new Error(err.message);
      }
      if (res.status === 404) {
        const err = parseWithLogging(api.videos.delete.responses[404], await res.json(), "videos.delete[404]");
        throw new Error(err.message);
      }
      if (!res.ok) throw new Error("Failed to delete video");
      return;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [api.videos.list.path] }),
  });
}
