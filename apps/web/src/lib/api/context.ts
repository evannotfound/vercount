import { APIError, createMiddleware } from "better-call";

import { auth } from "@/lib/auth";

export const requireUser = createMiddleware(async (ctx) => {
  const session = await auth.api.getSession({
    headers: ctx.headers ?? new Headers(),
  });

  if (!session?.user?.id) {
    throw new APIError(401, { message: "Unauthorized" });
  }

  return {
    session,
    user: session.user,
  };
});
