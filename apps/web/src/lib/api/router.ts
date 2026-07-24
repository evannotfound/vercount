import { APIError, createRouter } from "better-call";

import { endpoints } from "@/lib/api/endpoints";
import logger from "@/lib/logger";

export const apiRouter = createRouter(endpoints, {
  basePath: "/api",
  openapi: { disabled: true },
  onError(error, request) {
    if (error instanceof APIError) {
      return;
    }

    logger.error("Unexpected dashboard API error", {
      error,
      method: request.method,
      url: request.url,
    });

    return Response.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  },
});

export type ApiRouter = typeof apiRouter;
