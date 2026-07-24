import { APIError, createEndpoint } from "better-call";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { domains } from "@/db/schema";
import { requireUser } from "@/lib/api/context";
import { domainService } from "@/lib/domain-service";
import kv from "@/lib/kv";
import logger from "@/lib/logger";
import {
  EXPIRATION_TIME,
  getStoredPagePaths,
  MAX_TRACKED_PAGES_PER_HOST,
  PAGE_TRACKING_LIMIT_MESSAGE,
  pruneStoredPagePaths,
  setPagePVCounts,
  updateTotalUV,
} from "@/utils/counter";
import { safeDecodeURIComponent } from "@/utils/url";

const domainQuery = z.object({
  domain: z.string().trim().min(1),
});

const addDomainBody = z.object({
  domain: z.string().trim().min(1),
  verificationType: z.enum(["DNS", "FILE"]).optional(),
});

const analyticsBody = z.object({
  domainName: z.string().trim().min(1),
  sitePv: z.number().finite().optional(),
  siteUv: z.number().finite().optional(),
  pageViews: z
    .array(
      z.object({
        path: z.string().min(1),
        views: z.number().finite(),
      }),
    )
    .optional(),
});

const monitoredPageQuery = z.object({
  domain: z.string().trim().min(1),
  path: z.string().min(1),
});

const verificationMethodBody = z.object({
  domainId: z.string().min(1),
  verificationType: z.enum(["DNS", "FILE"]),
});

const domainIdBody = z.object({
  domainId: z.string().min(1),
});

const unlinkQuery = z.object({
  id: z.string().min(1),
});

type SerializedDomain<T> = Omit<T, "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

function serializeDomain<T extends { createdAt: Date; updatedAt: Date }>(
  domain: T,
): SerializedDomain<T> {
  return {
    ...domain,
    createdAt: domain.createdAt.toISOString(),
    updatedAt: domain.updatedAt.toISOString(),
  } as SerializedDomain<T>;
}

const listDomains = createEndpoint(
  "/domains",
  { method: "GET", use: [requireUser] },
  async (ctx) => {
    const result = await domainService.getDomains(ctx.context.user.id);

    if (!result.success || !result.domains) {
      throw new APIError(400, {
        message: result.message || "Failed to get domains",
      });
    }

    return {
      domains: result.domains.map(serializeDomain),
    };
  },
);

const addDomain = createEndpoint(
  "/domains",
  {
    method: "POST",
    body: addDomainBody,
    use: [requireUser],
  },
  async (ctx) => {
    const result = await domainService.addDomain(
      ctx.context.user.id,
      ctx.body.domain,
      ctx.body.verificationType,
    );

    if (!result.success || !result.domain) {
      throw new APIError(400, {
        message: result.message || "Failed to add domain",
      });
    }

    return {
      domain: result.domain.map(serializeDomain),
      message: result.message || "Domain added successfully",
    };
  },
);

const getAnalytics = createEndpoint(
  "/domains/analytics",
  {
    method: "GET",
    query: domainQuery,
    use: [requireUser],
  },
  async (ctx) => {
    const domain = await db.query.domains.findFirst({
      where: and(
        eq(domains.name, ctx.query.domain),
        eq(domains.userId, ctx.context.user.id),
      ),
    });

    if (!domain) {
      throw new APIError(404, {
        message: "Domain not found or does not belong to you",
      });
    }

    const counters = await domainService.getCountersForDomain(domain.name);
    return { counters };
  },
);

const updateAnalytics = createEndpoint(
  "/domains/analytics",
  {
    method: "POST",
    body: analyticsBody,
    use: [requireUser],
  },
  async (ctx) => {
    const domain = await db.query.domains.findFirst({
      where: and(
        eq(domains.name, ctx.body.domainName),
        eq(domains.userId, ctx.context.user.id),
      ),
    });

    if (!domain) {
      throw new APIError(404, {
        message: "Domain not found or does not belong to you",
      });
    }

    const { sitePv, siteUv, pageViews } = ctx.body;

    if (pageViews) {
      const stored = await setPagePVCounts(domain.name, pageViews);
      if (!stored) {
        throw new APIError(409, {
          message: PAGE_TRACKING_LIMIT_MESSAGE,
          limit: MAX_TRACKED_PAGES_PER_HOST,
        });
      }
    }

    const storedSitePv = sitePv ?? 0;
    await kv.set(`pv:site:${domain.name}`, storedSitePv);
    await kv.expire(`pv:site:${domain.name}`, EXPIRATION_TIME);

    if (siteUv !== undefined) {
      await updateTotalUV(domain.name, siteUv);
    }

    logger.info("Domain counters updated", {
      domainId: domain.id,
      sitePv: storedSitePv,
      siteUv: siteUv ?? 0,
      pageViewsCount: pageViews?.length ?? 0,
    });

    return {
      updated: true,
      domainId: domain.id,
      counters: {
        sitePv: storedSitePv,
        siteUv: siteUv ?? 0,
        pageViewsCount: pageViews?.length ?? 0,
      },
      message: "Domain counters updated successfully",
    };
  },
);

const listPages = createEndpoint(
  "/domains/pages",
  {
    method: "GET",
    query: domainQuery,
    use: [requireUser],
  },
  async (ctx) => {
    const domain = await db.query.domains.findFirst({
      where: and(
        eq(domains.name, ctx.query.domain),
        eq(domains.userId, ctx.context.user.id),
      ),
    });

    if (!domain) {
      throw new APIError(404, {
        message: "Domain not found or does not belong to you",
      });
    }

    const storedPaths = await getStoredPagePaths(domain.name);
    const pipeline = kv.pipeline();
    storedPaths.forEach((path) => {
      pipeline.get(`pv:page:${domain.name}:${path}`);
    });

    const values = await pipeline.exec();
    const stalePaths: string[] = [];
    const paths = storedPaths.filter((path, index) => {
      if (values[index] === null) {
        stalePaths.push(path);
        return false;
      }

      return true;
    });

    if (stalePaths.length > 0) {
      await pruneStoredPagePaths(domain.name, stalePaths);
    }

    logger.info("Paths fetched from KV", {
      domainId: domain.id,
      pathCount: paths.length,
    });

    return {
      paths,
      trackingLimit: MAX_TRACKED_PAGES_PER_HOST,
      decodedPaths: paths.map((path) => ({
        original: path,
        decoded: safeDecodeURIComponent(path),
      })),
    };
  },
);

const removeMonitoredPage = createEndpoint(
  "/domains/monitored-page",
  {
    method: "DELETE",
    query: monitoredPageQuery,
    use: [requireUser],
  },
  async (ctx) => {
    const domain = await db.query.domains.findFirst({
      where: and(
        eq(domains.name, ctx.query.domain),
        eq(domains.userId, ctx.context.user.id),
      ),
    });

    if (!domain) {
      throw new APIError(404, {
        message: "Domain not found or does not belong to you",
      });
    }

    logger.info("Monitored page marked as not monitored (KV data preserved)", {
      domainId: domain.id,
      path: ctx.query.path,
      decodedPath: safeDecodeURIComponent(ctx.query.path),
    });

    return {
      deleted: true,
      path: ctx.query.path,
      decodedPath: safeDecodeURIComponent(ctx.query.path),
      message: "Monitored page marked as not monitored (KV data preserved)",
    };
  },
);

const updateVerificationMethod = createEndpoint(
  "/domains/verification-method",
  {
    method: "POST",
    body: verificationMethodBody,
    use: [requireUser],
  },
  async (ctx) => {
    const domain = await db.query.domains.findFirst({
      where: and(
        eq(domains.id, ctx.body.domainId),
        eq(domains.userId, ctx.context.user.id),
      ),
    });

    if (!domain) {
      throw new APIError(404, { message: "Domain not found" });
    }

    const updatedDomain = await db
      .update(domains)
      .set({ verificationType: ctx.body.verificationType })
      .where(
        and(
          eq(domains.id, ctx.body.domainId),
          eq(domains.userId, ctx.context.user.id),
        ),
      )
      .returning();

    logger.info("Domain verification method updated", {
      domainId: domain.id,
      domain: domain.name,
      newVerificationType: ctx.body.verificationType,
    });

    return {
      domain: updatedDomain.map(serializeDomain),
      message: "Verification method updated successfully",
    };
  },
);

const verifyDomain = createEndpoint(
  "/domains/verify",
  {
    method: "POST",
    body: domainIdBody,
    use: [requireUser],
  },
  async (ctx) => {
    const result = await domainService.verifyDomain(
      ctx.context.user.id,
      ctx.body.domainId,
    );

    if (!result.success) {
      throw new APIError(result.message === "Domain not found" ? 404 : 400, {
        message: result.message || "Domain verification failed",
      });
    }

    logger.info("Domain verified successfully", {
      domainId: ctx.body.domainId,
    });

    return {
      verified: true,
      domainId: ctx.body.domainId,
      message: result.message || "Domain verified successfully",
    };
  },
);

const unlinkDomain = createEndpoint(
  "/domains/unlink",
  {
    method: "POST",
    query: unlinkQuery,
    use: [requireUser],
  },
  async (ctx) => {
    const domain = await db.query.domains.findFirst({
      where: and(
        eq(domains.id, ctx.query.id),
        eq(domains.userId, ctx.context.user.id),
      ),
    });

    if (!domain) {
      throw new APIError(404, { message: "Domain not found" });
    }

    await db
      .delete(domains)
      .where(
        and(
          eq(domains.id, ctx.query.id),
          eq(domains.userId, ctx.context.user.id),
        ),
      );

    logger.info("Domain unlinked", {
      domainId: domain.id,
      domainName: domain.name,
    });

    return {
      unlinked: true,
      domainId: domain.id,
      message: "Domain unlinked successfully. Analytics data has been preserved.",
    };
  },
);

export const domainEndpoints = {
  listDomains,
  addDomain,
  getAnalytics,
  updateAnalytics,
  listPages,
  removeMonitoredPage,
  updateVerificationMethod,
  verifyDomain,
  unlinkDomain,
};
