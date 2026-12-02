export function clientIP(headers: Headers): string {
  // Public ingress must overwrite X-Real-IP with its trusted client address.
  return headers.get("x-real-ip")?.trim()
    || headers.get("x-forwarded-for")?.split(",")[0].trim()
    || "127.0.0.1";
}
