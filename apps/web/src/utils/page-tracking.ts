export const MAX_TRACKED_PAGES_PER_HOST = 10_000;
export const MAX_NEW_PAGES_PER_HOST_PER_HOUR = 100;
export const PAGE_TRACKING_LIMIT_MESSAGE =
  "This domain has reached the 10,000 page tracking limit";

const EXPIRATION_TIME = 60 * 60 * 24 * 30 * 3;
const PAGE_INVENTORY_KEY_PREFIX = "pv:page:index:";
const PAGE_INVENTORY_READY_KEY_PREFIX = "pv:page:ready:";
const PAGE_MAINTENANCE_KEY_PREFIX = "repair:page:lock:";
const PAGE_ADMISSION_RATE_KEY_PREFIX = "pv:page:admission:";
const PAGE_ADMISSION_WINDOW_SECONDS = 60 * 60;
const PAGE_SCAN_COUNT = 200;
const PAGE_ADMISSION_SCRIPT = `
if redis.call("EXISTS", KEYS[3]) == 1 then
  return 0
end
if redis.call("SISMEMBER", KEYS[1], ARGV[1]) == 1 then
  if redis.call("SCARD", KEYS[1]) <= tonumber(ARGV[2]) then
    redis.call("EXPIRE", KEYS[1], ARGV[3])
    if redis.call("EXISTS", KEYS[2]) == 1 then
      redis.call("EXPIRE", KEYS[2], ARGV[3])
    end
  end
  return 1
end
if redis.call("EXISTS", KEYS[5]) == 1 then
  if redis.call("SCARD", KEYS[1]) < tonumber(ARGV[2]) then
    redis.call("SADD", KEYS[1], ARGV[1])
  end
  if redis.call("SCARD", KEYS[1]) <= tonumber(ARGV[2]) then
    redis.call("EXPIRE", KEYS[1], ARGV[3])
    if redis.call("EXISTS", KEYS[2]) == 1 then
      redis.call("EXPIRE", KEYS[2], ARGV[3])
    end
  end
  return 1
end
if redis.call("SCARD", KEYS[1]) >= tonumber(ARGV[2]) then
  return 0
end
if ARGV[6] == "1" then
  local admitted = tonumber(redis.call("GET", KEYS[4]) or "0")
  if admitted >= tonumber(ARGV[4]) then
    return 0
  end
end
redis.call("SADD", KEYS[1], ARGV[1])
redis.call("EXPIRE", KEYS[1], ARGV[3])
if ARGV[6] == "1" then
  local newAdmitted = redis.call("INCR", KEYS[4])
  if newAdmitted == 1 then
    redis.call("EXPIRE", KEYS[4], ARGV[5])
  end
end
if redis.call("EXISTS", KEYS[2]) == 1 then
  redis.call("EXPIRE", KEYS[2], ARGV[3])
end
return 1
`;
const SET_PAGES_SCRIPT = `
if redis.call("EXISTS", KEYS[3]) == 1 then
  return 0
end
local newPaths = {}
local existingPaths = {}
for index = 3, #ARGV, 2 do
  local path = ARGV[index]
  local pageKeyIndex = 4 + ((index - 3) / 2)
  if redis.call("SISMEMBER", KEYS[1], path) == 0 then
    if redis.call("EXISTS", KEYS[pageKeyIndex]) == 1 then
      table.insert(existingPaths, path)
    else
      table.insert(newPaths, path)
    end
  end
end
if #newPaths > 0 and redis.call("SCARD", KEYS[1]) + #newPaths > tonumber(ARGV[1]) then
  return 0
end
for _, path in ipairs(newPaths) do
  redis.call("SADD", KEYS[1], path)
end
for _, path in ipairs(existingPaths) do
  if redis.call("SCARD", KEYS[1]) < tonumber(ARGV[1]) then
    redis.call("SADD", KEYS[1], path)
  end
end
for index = 3, #ARGV, 2 do
  local pageKeyIndex = 4 + ((index - 3) / 2)
  redis.call("SET", KEYS[pageKeyIndex], ARGV[index + 1], "EX", ARGV[2])
end
if redis.call("SCARD", KEYS[1]) <= tonumber(ARGV[1]) then
  redis.call("EXPIRE", KEYS[1], ARGV[2])
  if redis.call("EXISTS", KEYS[2]) == 1 then
    redis.call("EXPIRE", KEYS[2], ARGV[2])
  end
end
return 1
`;
const MARK_INVENTORY_READY_SCRIPT = `
if redis.call("EXISTS", KEYS[2]) == 1 then
  return 0
end
redis.call("SET", KEYS[1], "1", "EX", ARGV[1])
return 1
`;

export interface PageTrackingStore {
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
  exists(key: string): Promise<number>;
  scan(
    cursor: number,
    options: { match: string; count: number },
  ): Promise<[string | number, unknown[]]>;
  sscan(
    key: string,
    cursor: number,
    options: { count: number },
  ): Promise<[string | number, unknown[]]>;
}

export function pageInventoryKey(host: string): string {
  return `${PAGE_INVENTORY_KEY_PREFIX}${host}`;
}

export function pageInventoryReadyKey(host: string): string {
  return `${PAGE_INVENTORY_READY_KEY_PREFIX}${host}`;
}

export function pageMaintenanceKey(host: string): string {
  return `${PAGE_MAINTENANCE_KEY_PREFIX}${host}`;
}

export function pageAdmissionRateKey(host: string): string {
  return `${PAGE_ADMISSION_RATE_KEY_PREFIX}${host}`;
}

export async function admitPage(
  store: PageTrackingStore,
  host: string,
  path: string,
  rateLimited = true,
): Promise<boolean> {
  const result = await store.eval(
    PAGE_ADMISSION_SCRIPT,
    [
      pageInventoryKey(host),
      pageInventoryReadyKey(host),
      pageMaintenanceKey(host),
      pageAdmissionRateKey(host),
      `pv:page:${host}:${path}`,
    ],
    [
      path,
      String(MAX_TRACKED_PAGES_PER_HOST),
      String(EXPIRATION_TIME),
      String(MAX_NEW_PAGES_PER_HOST_PER_HOUR),
      String(PAGE_ADMISSION_WINDOW_SECONDS),
      rateLimited ? "1" : "0",
    ],
  );

  return Number(result) === 1;
}

export async function setPages(
  store: PageTrackingStore,
  host: string,
  pages: Array<{ path: string; value: number }>,
): Promise<boolean> {
  const uniquePages = Array.from(
    new Map(pages.map((page) => [page.path, page])).values(),
  );
  if (uniquePages.length === 0) {
    return true;
  }

  const result = await store.eval(
    SET_PAGES_SCRIPT,
    [
      pageInventoryKey(host),
      pageInventoryReadyKey(host),
      pageMaintenanceKey(host),
      ...uniquePages.map((page) => `pv:page:${host}:${page.path}`),
    ],
    [
      String(MAX_TRACKED_PAGES_PER_HOST),
      String(EXPIRATION_TIME),
      ...uniquePages.flatMap((page) => [page.path, String(page.value)]),
    ],
  );

  return Number(result) === 1;
}

async function scanPagePaths(
  store: PageTrackingStore,
  host: string,
): Promise<{ paths: string[]; complete: boolean }> {
  let cursor = 0;
  const prefix = `pv:page:${host}:`;
  const paths = new Set<string>();

  do {
    const [nextCursor, scannedKeys] = await store.scan(cursor, {
      match: `pv:page:${host}:*`,
      count: PAGE_SCAN_COUNT,
    });

    for (const rawKey of scannedKeys) {
      const key = String(rawKey);
      if (!key.startsWith(prefix)) {
        continue;
      }
      const path = key.substring(prefix.length);
      if (path) {
        paths.add(path);
      }
    }
    cursor = Number(nextCursor || 0);
    if (
      paths.size > MAX_TRACKED_PAGES_PER_HOST ||
      (paths.size === MAX_TRACKED_PAGES_PER_HOST && cursor !== 0)
    ) {
      return {
        paths: Array.from(paths).slice(0, MAX_TRACKED_PAGES_PER_HOST),
        complete: false,
      };
    }
  } while (cursor !== 0);

  return { paths: Array.from(paths), complete: true };
}

async function scanInventory(
  store: PageTrackingStore,
  inventoryKey: string,
): Promise<string[]> {
  let cursor = 0;
  const paths = new Set<string>();

  do {
    const [nextCursor, scannedPaths] = await store.sscan(inventoryKey, cursor, {
      count: PAGE_SCAN_COUNT,
    });

    scannedPaths.forEach((path) => paths.add(String(path)));
    cursor = Number(nextCursor || 0);
    if (paths.size >= MAX_TRACKED_PAGES_PER_HOST) {
      return Array.from(paths).slice(0, MAX_TRACKED_PAGES_PER_HOST);
    }
  } while (cursor !== 0);

  return Array.from(paths);
}

async function admitPaths(
  store: PageTrackingStore,
  host: string,
  paths: string[],
): Promise<string[]> {
  const admittedPaths: string[] = [];

  for (let start = 0; start < paths.length; start += PAGE_SCAN_COUNT) {
    const batch = paths.slice(start, start + PAGE_SCAN_COUNT);
    const results = await Promise.all(
      batch.map((path) => admitPage(store, host, path, false)),
    );

    results.forEach((admitted, index) => {
      if (admitted) {
        admittedPaths.push(batch[index]);
      }
    });

    if (admittedPaths.length >= MAX_TRACKED_PAGES_PER_HOST) {
      break;
    }
  }

  return admittedPaths.slice(0, MAX_TRACKED_PAGES_PER_HOST);
}

export async function getStoredPagePaths(
  store: PageTrackingStore,
  host: string,
): Promise<string[]> {
  const inventoryKey = pageInventoryKey(host);
  const readyKey = pageInventoryReadyKey(host);
  const inventoryExists = Boolean(await store.exists(inventoryKey));

  if (inventoryExists && (await store.exists(readyKey))) {
    const paths = await scanInventory(store, inventoryKey);
    return Array.from(new Set(paths));
  }

  if (await store.exists(pageMaintenanceKey(host))) {
    return inventoryExists ? scanInventory(store, inventoryKey) : [];
  }

  const { paths, complete } = await scanPagePaths(store, host);
  const admittedPaths = await admitPaths(store, host, paths);
  if (await store.exists(pageMaintenanceKey(host))) {
    return inventoryExists ? scanInventory(store, inventoryKey) : [];
  }
  if (complete && admittedPaths.length === paths.length) {
    await store.eval(
      MARK_INVENTORY_READY_SCRIPT,
      [readyKey, pageMaintenanceKey(host)],
      [String(EXPIRATION_TIME)],
    );
  }

  return (await store.exists(inventoryKey))
    ? scanInventory(store, inventoryKey)
    : [];
}
