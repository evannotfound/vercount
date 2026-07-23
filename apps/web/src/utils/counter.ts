import kv from "@/lib/kv";
import logger from "@/lib/logger";
import {
  fetchBusuanziPagePVValue,
  fetchBusuanziSitePVValue,
  fetchBusuanziSiteUVValue,
} from "@/utils/busuanzi";
import {
  admitPage as admitTrackedPage,
  getStoredPagePaths as getTrackedPagePaths,
  MAX_TRACKED_PAGES_PER_HOST,
  PAGE_TRACKING_LIMIT_MESSAGE,
  pageInventoryKey,
  pageInventoryReadyKey,
  pageMaintenanceKey,
  setPages as setTrackedPages,
} from "@/utils/page-tracking";

export { MAX_TRACKED_PAGES_PER_HOST, PAGE_TRACKING_LIMIT_MESSAGE };

// Constants
export const EXPIRATION_TIME = 60 * 60 * 24 * 30 * 3; // 3 months in seconds
const SITE_UV_COUNT_KEY_PREFIX = "uv:site:count:";
const INITIALIZE_PAGE_SCRIPT = `
if redis.call("EXISTS", KEYS[4]) == 1 then
  return -1
end
local current = redis.call("GET", KEYS[1])
if current then
  return tonumber(current)
end
if redis.call("SISMEMBER", KEYS[2], ARGV[3]) == 0 then
  if redis.call("SCARD", KEYS[2]) >= tonumber(ARGV[4]) then
    return -1
  end
  redis.call("SADD", KEYS[2], ARGV[3])
end
redis.call("SET", KEYS[1], ARGV[1], "EX", ARGV[2])
if redis.call("SCARD", KEYS[2]) <= tonumber(ARGV[4]) then
  redis.call("EXPIRE", KEYS[2], ARGV[2])
  if redis.call("EXISTS", KEYS[3]) == 1 then
    redis.call("EXPIRE", KEYS[3], ARGV[2])
  end
end
return tonumber(ARGV[1])
`;
const INCREMENT_PAGE_SCRIPT = `
if redis.call("EXISTS", KEYS[4]) == 1 then
  return -1
end
local pageExists = redis.call("EXISTS", KEYS[1])
if redis.call("SISMEMBER", KEYS[2], ARGV[2]) == 0 then
  if pageExists == 0 and redis.call("SCARD", KEYS[2]) >= tonumber(ARGV[3]) then
    return -1
  end
  if redis.call("SCARD", KEYS[2]) < tonumber(ARGV[3]) then
    redis.call("SADD", KEYS[2], ARGV[2])
  end
end
local count = redis.call("INCR", KEYS[1])
redis.call("EXPIRE", KEYS[1], ARGV[1])
if redis.call("SCARD", KEYS[2]) <= tonumber(ARGV[3]) then
  redis.call("EXPIRE", KEYS[2], ARGV[1])
  if redis.call("EXISTS", KEYS[3]) == 1 then
    redis.call("EXPIRE", KEYS[3], ARGV[1])
  end
end
return count
`;

// Types
export interface SanitizedUrl {
  host: string;
  path: string;
}

function getSiteUVCountKey(hostSanitized: string): string {
  return `${SITE_UV_COUNT_KEY_PREFIX}${hostSanitized}`;
}

async function admitPage(
  hostSanitized: string,
  pathSanitized: string,
  rateLimited = true,
): Promise<boolean> {
  return admitTrackedPage(kv, hostSanitized, pathSanitized, rateLimited);
}

export async function setPagePVCounts(
  host: string,
  pages: Array<{ path: string; views: number }>,
): Promise<boolean> {
  const hostSanitized = sanitizeUrlPath(host, "").host;
  const sanitizedPages = pages.map((page) => ({
    path: sanitizeUrlPath(hostSanitized, page.path).path,
    value: Math.max(0, Number(page.views || 0)),
  }));
  return setTrackedPages(kv, hostSanitized, sanitizedPages);
}

function logPageLimit(hostSanitized: string, pathSanitized: string): void {
  logger.warn("Page tracking limit reached", {
    event: "counter.page.limit_reached",
    host: hostSanitized,
    path: pathSanitized,
    limit: MAX_TRACKED_PAGES_PER_HOST,
  });
}

async function initializeCounterValue(
  counterKey: string,
  resolveInitialValue: () => Promise<number>,
): Promise<number> {
  const existingValue = await kv.get(counterKey);

  if (existingValue !== null) {
    return Number(existingValue || 0);
  }

  const initialValue = Math.max(0, Number((await resolveInitialValue()) || 0));
  await kv.set(counterKey, initialValue, { ex: EXPIRATION_TIME });
  return initialValue;
}

async function initializeSitePVCount(
  hostSanitized: string,
  hostOriginal: string,
): Promise<number> {
  return initializeCounterValue(`pv:site:${hostSanitized}`, async () =>
    Number((await fetchBusuanziSitePVValue(hostSanitized, hostOriginal)) || 0),
  );
}

async function initializePagePVCount(
  hostSanitized: string,
  pathSanitized: string,
  hostOriginal: string,
): Promise<number | null> {
  const pageKey = `pv:page:${hostSanitized}:${pathSanitized}`;
  const existingValue = await kv.get(pageKey);
  if (existingValue !== null) {
    return Number(existingValue || 0);
  }

  const initialValue = Math.max(
    0,
    Number(
      (await fetchBusuanziPagePVValue(
        hostSanitized,
        pathSanitized,
        hostOriginal,
      )) || 0,
    ),
  );
  const result = Number(
    await kv.eval(
      INITIALIZE_PAGE_SCRIPT,
      [
        pageKey,
        pageInventoryKey(hostSanitized),
        pageInventoryReadyKey(hostSanitized),
        pageMaintenanceKey(hostSanitized),
      ],
      [
        String(initialValue),
        String(EXPIRATION_TIME),
        pathSanitized,
        String(MAX_TRACKED_PAGES_PER_HOST),
      ],
    ),
  );

  return result < 0 ? null : result;
}

async function initializeSiteUVCount(
  hostSanitized: string,
  hostOriginal: string,
): Promise<number> {
  return initializeCounterValue(getSiteUVCountKey(hostSanitized), async () =>
    Number((await fetchBusuanziSiteUVValue(hostSanitized, hostOriginal)) || 0),
  );
}

/**
 * Sanitizes a URL path to ensure it's a valid web path
 * @param host The hostname
 * @param path The path
 * @returns A sanitized version of the host and path
 */
export function sanitizeUrlPath(host: string, path: string): SanitizedUrl {
  // Check if host is empty (which happens with file:// URLs)
  if (!host) {
    logger.warn(`Invalid host detected: empty host with path ${path}`);
    return { host: "invalid-host", path: "/invalid-path" };
  }

  // Check if path starts with a drive letter (like /D:/)
  if (/^\/[A-Za-z]:\//.test(path)) {
    logger.warn(`Local file path detected: ${path}`);
    return { host, path: "/invalid-local-path" };
  }

  // Ensure path starts with a slash
  if (!path.startsWith("/")) {
    path = "/" + path;
  }

  // Normalize index files to root path
  if (/^\/(index|index\.html|index\.htm)$/.test(path)) {
    path = "/";
  }

  // Remove trailing slash except for root path
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }

  // Normalize paths ending with /index, /index.html, or /index.htm
  if (/\/index(\.html|\.htm)?$/.test(path)) {
    path = path.replace(/\/index(\.html|\.htm)?$/, "");
    // If we removed everything, ensure we have at least the root path
    if (path === "") {
      path = "/";
    }
  }

  // Limit path length to prevent abuse
  if (path.length > 200) {
    logger.warn(`Path too long: ${path.substring(0, 50)}...`);
    path = path.substring(0, 200);
  }

  return { host, path };
}

/**
 * Get known stored page paths for a host and lazily rebuild the inventory from
 * existing page keys when the inventory is missing.
 */
export async function getStoredPagePaths(host: string): Promise<string[]> {
  const sanitized = sanitizeUrlPath(host, "");
  const hostSanitized = sanitized.host;
  return getTrackedPagePaths(kv, hostSanitized);
}

/**
 * Remove stale page paths from the per-domain inventory set.
 */
export async function pruneStoredPagePaths(
  host: string,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) {
    return;
  }

  const sanitized = sanitizeUrlPath(host, "");
  await kv.srem(pageInventoryKey(sanitized.host), ...paths);
}

/**
 * Persist an exact page PV value and keep the page inventory in sync.
 */
export async function setPagePVCount(
  host: string,
  path: string,
  pageViews: number,
): Promise<number | null> {
  const sanitized = sanitizeUrlPath(host, path);
  const hostSanitized = sanitized.host;
  const pathSanitized = sanitized.path;
  const normalizedValue = Math.max(0, Number(pageViews || 0));

  const stored = await setPagePVCounts(hostSanitized, [
    { path: pathSanitized, views: normalizedValue },
  ]);
  if (!stored) {
    logPageLimit(hostSanitized, pathSanitized);
    return null;
  }

  return normalizedValue;
}

/**
 * Get site unique visitor count from unified counters
 * @param host The hostname
 * @param path The path
 * @returns The number of unique visitors
 */
export async function fetchSiteUVHistory(
  host: string,
  path: string,
): Promise<number> {
  try {
    // Sanitize the URL components
    const sanitized = sanitizeUrlPath(host, path);
    const hostSanitized = sanitized.host;
    const siteUVKey = getSiteUVCountKey(hostSanitized);

    await initializeSiteUVCount(hostSanitized, host);

    const [siteUV] = await Promise.all([
      kv.get(siteUVKey),
      kv.expire(siteUVKey, EXPIRATION_TIME),
    ]);
    const total = Number(siteUV || 0);

    logger.debug(
      `Site UV for host: https://${hostSanitized}${sanitized.path}, site_uv: ${total}`,
    );
    return total;
  } catch (error) {
    logger.error(`Error getting site UV data: ${error}`);
    return 0;
  }
}

/**
 * Get site page view count, initializing a local value on first touch.
 * @param host The hostname
 * @param path The path
 * @returns The number of site page views
 */
export async function fetchSitePVHistory(
  host: string,
  path: string,
): Promise<number> {
  try {
    // Sanitize the URL components
    const sanitized = sanitizeUrlPath(host, path);
    const hostSanitized = sanitized.host;
    const result = await initializeSitePVCount(hostSanitized, host);

    logger.debug(
      `Site PV for host: https://${hostSanitized}${sanitized.path}, site_pv: ${result}`,
    );
    return result;
  } catch (error) {
    logger.error(`Error getting site PV data: ${error}`);
    return 0;
  }
}

/**
 * Get page view count for a specific page, initializing a local value on first touch.
 * @param host The hostname
 * @param path The path
 * @returns The number of page views
 */
export async function fetchPagePVHistory(
  host: string,
  path: string,
): Promise<number> {
  try {
    // Sanitize the URL components
    const sanitized = sanitizeUrlPath(host, path);
    const hostSanitized = sanitized.host;
    const pathSanitized = sanitized.path;

    if (!(await admitPage(hostSanitized, pathSanitized))) {
      logPageLimit(hostSanitized, pathSanitized);
      return 0;
    }

    const result = await initializePagePVCount(
      hostSanitized,
      pathSanitized,
      host,
    );
    if (result === null) {
      return 0;
    }

    logger.debug(
      `Page PV for host: https://${hostSanitized}${pathSanitized}, page_pv: ${result}`,
    );
    return result;
  } catch (error) {
    logger.error(`Error getting page PV data: ${error}`);
    return 0;
  }
}

/**
 * Increment and return page view count
 * @param host The hostname
 * @param path The path
 * @returns The updated page view count
 */
export async function incrementPagePV(
  host: string,
  path: string,
): Promise<number> {
  try {
    // Sanitize the URL components
    const sanitized = sanitizeUrlPath(host, path);
    const hostSanitized = sanitized.host;
    const pathSanitized = sanitized.path;

    if (!(await admitPage(hostSanitized, pathSanitized))) {
      logPageLimit(hostSanitized, pathSanitized);
      return 0;
    }

    const initialValue = await initializePagePVCount(
      hostSanitized,
      pathSanitized,
      host,
    );
    if (initialValue === null) {
      return 0;
    }

    logger.debug(
      `Updating page PV for host: https://${hostSanitized}${pathSanitized}`,
    );
    const pageKey = `pv:page:${hostSanitized}:${pathSanitized}`;

    const pagePV = Number(
      await kv.eval(
        INCREMENT_PAGE_SCRIPT,
        [
          pageKey,
          pageInventoryKey(hostSanitized),
          pageInventoryReadyKey(hostSanitized),
          pageMaintenanceKey(hostSanitized),
        ],
        [
          String(EXPIRATION_TIME),
          pathSanitized,
          String(MAX_TRACKED_PAGES_PER_HOST),
        ],
      ),
    );
    if (pagePV < 0) {
      return 0;
    }

    logger.debug(
      `Page PV updated for host: https://${hostSanitized}${pathSanitized}, page_pv: ${pagePV}`,
    );

    return Number(pagePV);
  } catch (error) {
    logger.error(`Error updating page PV: ${error}`);
    return 0;
  }
}

/**
 * Increment and return site page view count
 * @param host The hostname
 * @returns The updated site page view count
 */
export async function incrementSitePV(host: string): Promise<number> {
  try {
    // Sanitize the host
    const sanitized = sanitizeUrlPath(host, "");
    const hostSanitized = sanitized.host;

    await initializeSitePVCount(hostSanitized, host);

    logger.debug(`Updating site PV for host: https://${hostSanitized}`);
    const siteKey = `pv:site:${hostSanitized}`;

    const [sitePV] = await Promise.all([
      kv.incr(siteKey),
      kv.expire(siteKey, EXPIRATION_TIME),
    ]);

    logger.debug(
      `Site PV updated for host: https://${hostSanitized}, site_pv: ${sitePV}`,
    );

    return Number(sitePV);
  } catch (error) {
    logger.error(`Error updating site PV: ${error}`);
    return 0;
  }
}

/**
 * Record a unique visitor for a site
 * @param host The hostname
 * @param isNewVisitor Whether the client marked this request as a new UV
 * @returns The updated unique visitor count
 */
export async function recordSiteUV(
  host: string,
  isNewVisitor: boolean,
): Promise<number> {
  try {
    // Sanitize the host
    const sanitized = sanitizeUrlPath(host, "");
    const hostSanitized = sanitized.host;
    const siteUVKey = getSiteUVCountKey(hostSanitized);

    await initializeSiteUVCount(hostSanitized, host);

    logger.debug(`Updating site UV for host: https://${hostSanitized}`);
    const [siteUV] = await Promise.all([
      isNewVisitor ? kv.incr(siteUVKey) : kv.get(siteUVKey),
      kv.expire(siteUVKey, EXPIRATION_TIME),
    ]);
    const total = Number(siteUV || 0);

    logger.debug(
      `Site UV updated for host: https://${hostSanitized}, is_new_uv: ${isNewVisitor}, total_site_uv: ${total}`,
    );

    return total;
  } catch (error) {
    logger.error(`Error updating site UV: ${error}`);
    return 0;
  }
}

/**
 * Update the stored UV value for a domain
 * @param hostSanitized The sanitized hostname
 * @param newUvValue The new total UV value to set
 * @returns The updated UV value
 */
export async function updateTotalUV(
  hostSanitized: string,
  newUvValue: number,
): Promise<number> {
  const siteUVKey = getSiteUVCountKey(hostSanitized);
  const normalizedValue = Math.max(0, Number(newUvValue || 0));

  await kv.set(siteUVKey, normalizedValue, { ex: EXPIRATION_TIME });

  return normalizedValue;
}
