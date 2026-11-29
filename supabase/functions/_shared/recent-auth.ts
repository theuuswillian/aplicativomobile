export function hasRecentAuthentication(authTime: unknown, nowMs = Date.now()): boolean {
  if (typeof authTime !== "number" || !Number.isSafeInteger(authTime) || authTime < 0 || !Number.isFinite(nowMs)) {
    return false;
  }
  const nowSeconds = Math.floor(nowMs / 1000);
  return nowSeconds - authTime <= 15 * 60 && authTime <= nowSeconds + 120;
}
