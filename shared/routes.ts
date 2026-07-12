import { z } from "zod";
import {
  insertModSchema,
  insertFusionSchema,
  insertVideoSchema,
  mods,
  fusions,
  videos,
  users,
} from "./schema";

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  unauthorized: z.object({
    message: z.string(),
  }),
  forbidden: z.object({
    message: z.string(),
  }),
};

export const api = {
  auth: {
    login: {
      method: "POST" as const,
      path: "/api/login" as const,
      input: z.object({
        email: z.string().email(),
        password: z.string().min(6),
      }),
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: errorSchemas.unauthorized,
      },
    },
    logout: {
      method: "POST" as const,
      path: "/api/logout" as const,
      responses: {
        200: z.void(),
      },
    },
    me: {
      method: "GET" as const,
      path: "/api/user" as const,
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: z.null(),
      },
    },
    upload: {
      method: "POST" as const,
      path: "/api/upload" as const,
      responses: {
        200: z.object({ url: z.string() }),
        400: z.object({ message: z.string() }),
        403: errorSchemas.forbidden,
      },
    },
  },
  mods: {
    list: {
      method: "GET" as const,
      path: "/api/mods" as const,
      responses: {
        200: z.array(z.custom<typeof mods.$inferSelect>()),
      },
    },
    get: {
      method: "GET" as const,
      path: "/api/mods/:id" as const,
      responses: {
        200: z.custom<typeof mods.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/mods" as const,
      input: insertModSchema,
      responses: {
        201: z.custom<typeof mods.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
      },
    },
    update: {
      method: "PUT" as const,
      path: "/api/mods/:id" as const,
      input: insertModSchema.partial(),
      responses: {
        200: z.custom<typeof mods.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: "DELETE" as const,
      path: "/api/mods/:id" as const,
      responses: {
        204: z.void(),
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
        404: errorSchemas.notFound,
      },
    },
  },
  fusions: {
    list: {
      method: "GET" as const,
      path: "/api/fusions" as const,
      responses: {
        200: z.array(z.custom<typeof fusions.$inferSelect>()),
      },
    },
    get: {
      method: "GET" as const,
      path: "/api/fusions/:id" as const,
      responses: {
        200: z.custom<typeof fusions.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/fusions" as const,
      input: insertFusionSchema,
      responses: {
        201: z.custom<typeof fusions.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
      },
    },
    update: {
      method: "PUT" as const,
      path: "/api/fusions/:id" as const,
      input: insertFusionSchema.partial(),
      responses: {
        200: z.custom<typeof fusions.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: "DELETE" as const,
      path: "/api/fusions/:id" as const,
      responses: {
        204: z.void(),
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
        404: errorSchemas.notFound,
      },
    },
  },
  videos: {
    list: {
      method: "GET" as const,
      path: "/api/videos" as const,
      responses: {
        200: z.array(z.custom<typeof videos.$inferSelect>()),
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/videos" as const,
      input: insertVideoSchema,
      responses: {
        201: z.custom<typeof videos.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
      },
    },
    update: {
      method: "PUT" as const,
      path: "/api/videos/:id" as const,
      input: insertVideoSchema.partial(),
      responses: {
        200: z.custom<typeof videos.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: "DELETE" as const,
      path: "/api/videos/:id" as const,
      responses: {
        204: z.void(),
        401: errorSchemas.unauthorized,
        403: errorSchemas.forbidden,
        404: errorSchemas.notFound,
      },
    },
  },
};

export function buildUrl(
  path: string,
  params?: Record<string, string | number>,
): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type LoginInput = z.infer<typeof api.auth.login.input>;
export type LoginResponse = z.infer<typeof api.auth.login.responses[200]>;
export type ModsListResponse = z.infer<typeof api.mods.list.responses[200]>;
export type ModResponse = z.infer<typeof api.mods.get.responses[200]>;
export type FusionsListResponse = z.infer<typeof api.fusions.list.responses[200]>;
export type FusionResponse = z.infer<typeof api.fusions.get.responses[200]>;
export type VideosListResponse = z.infer<typeof api.videos.list.responses[200]>;
export type VideoResponse = z.infer<typeof api.videos.list.responses[200]>[number];
export type ValidationError = z.infer<typeof errorSchemas.validation>;
export type NotFoundError = z.infer<typeof errorSchemas.notFound>;
export type UnauthorizedError = z.infer<typeof errorSchemas.unauthorized>;
export type ForbiddenError = z.infer<typeof errorSchemas.forbidden>;
