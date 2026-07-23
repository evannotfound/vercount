import { NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth";
import logger from "@/lib/logger";
import { successResponse, ApiErrors, errorResponse } from "@/lib/api-response";
import kv from "@/lib/kv";
import {
  setPagePVCounts,
  updateTotalUV,
  EXPIRATION_TIME,
  MAX_TRACKED_PAGES_PER_HOST,
  PAGE_TRACKING_LIMIT_MESSAGE,
} from "@/utils/counter";
import { domainService } from "@/lib/domain-service";
import { db } from "@/db";
import { domains } from "@/db/schema";
import { and, eq } from "drizzle-orm";

// POST handler - Update counter values for a domain
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();

    if (!session || !session.user) {
      return ApiErrors.unauthorized();
    }

    const userId = session.user.id;
    if (!userId) {
      return ApiErrors.badRequest("User ID not found in session");
    }

    const data = await req.json();

    if (!data.domainName) {
      return ApiErrors.badRequest("Domain name is required");
    }

    const domain = await db.query.domains.findFirst({
      where: and(eq(domains.name, data.domainName), eq(domains.userId, userId)),
    });

    if (!domain) {
      return ApiErrors.notFound("Domain not found or does not belong to you");
    }

    // Update the counter values
    const { sitePv, siteUv, pageViews } = data;

    // Save the counter values to Redis
    const hostSanitized = domain.name;

    if (pageViews && Array.isArray(pageViews)) {
      const stored = await setPagePVCounts(hostSanitized, pageViews);
      if (!stored) {
        return errorResponse(PAGE_TRACKING_LIMIT_MESSAGE, 409, {
          limit: MAX_TRACKED_PAGES_PER_HOST,
        });
      }
    }

    // Update site PV in Redis
    await kv.set(`pv:site:${hostSanitized}`, sitePv || 0);
    await kv.expire(`pv:site:${hostSanitized}`, EXPIRATION_TIME); // 3 months

    // Update site UV if provided
    if (siteUv !== undefined) {
      await updateTotalUV(hostSanitized, siteUv);
    }

    logger.info("Domain counters updated", {
      domainId: domain.id,
      sitePv: sitePv || 0,
      siteUv: siteUv || 0,
      pageViewsCount: pageViews?.length || 0,
    });

    return successResponse(
      {
        updated: true,
        domainId: domain.id,
        counters: {
          sitePv: sitePv || 0,
          siteUv: siteUv || 0,
          pageViewsCount: pageViews?.length || 0,
        },
      },
      "Domain counters updated successfully",
    );
  } catch (error) {
    logger.error("Error in POST /api/domains/analytics", { error });
    return ApiErrors.internalError();
  }
}

// GET handler - Get counter values for a domain
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();

    if (!session || !session.user) {
      return ApiErrors.unauthorized();
    }

    const userId = session.user.id;
    if (!userId) {
      return ApiErrors.badRequest("User ID not found in session");
    }

    const url = new URL(req.url);
    const domainName = url.searchParams.get("domain");

    if (!domainName) {
      return ApiErrors.badRequest("Domain name is required");
    }

    // Check if the domain belongs to the user
    const domain = await db.query.domains.findFirst({
      where: and(eq(domains.name, domainName), eq(domains.userId, userId)),
    });

    if (!domain) {
      return ApiErrors.notFound("Domain not found or does not belong to you");
    }

    // Use the domain service to get counters
    // This now uses Redis exclusively and is optimized with pipelines
    const counters = await domainService.getCountersForDomain(domainName);

    return successResponse({ counters });
  } catch (error) {
    logger.error("Error in GET /api/domains/analytics", { error });
    return ApiErrors.internalError();
  }
}
