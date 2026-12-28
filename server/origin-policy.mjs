const DEFAULT_FRONTEND_ORIGINS = ["https://apex-moto-garage.onrender.com"];

function isLoopbackOrigin(origin) {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  } catch {
    return false;
  }
}

export function isAllowedOrigin(origin, configuredOrigins = []) {
  // Non-browser clients may omit Origin. Browser origins must match an exact
  // configured value; when no explicit list is supplied, allow the production
  // frontend instead of accidentally rejecting every browser connection.
  if (!origin) return true;
  const configured = Array.isArray(configuredOrigins)
    ? configuredOrigins.map((value) => String(value).trim()).filter(Boolean)
    : [];
  if (!configured.length) {
    return DEFAULT_FRONTEND_ORIGINS.includes(origin) || isLoopbackOrigin(origin);
  }
  const allowed = configured;
  return allowed.includes(origin);
}
