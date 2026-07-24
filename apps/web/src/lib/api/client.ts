"use client";

import { createClient } from "better-call/client";

import type { apiRouter } from "@/lib/api/router";

export const apiClient = createClient<typeof apiRouter>({
  baseURL: "/api",
});

export function throwApiClientError(
  error: { message?: string; statusText?: string } | null,
) {
  if (error) {
    throw new Error(error.message || error.statusText || "Request failed");
  }
}

export function requireApiClientData<T>(data: T | null): T {
  if (data === null) {
    throw new Error("Request failed");
  }

  return data;
}
