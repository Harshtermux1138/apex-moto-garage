const DEFAULT_FRONTEND_ORIGINS = ["https://apex-moto-garage.onrender.com"];

export function isAllowedOrigin(origin, configuredOrigins = []) {
  // Non-browser clients may omit Origin. Browser origins must match an exact
  // configured value; when no explicit list is supplied, allow the production
  // frontend instead of accidentally rejecting every browser connection.
  if (!origin) return true;
  const configured = Array.isArray(configuredOrigins)
    ? configuredOrigins.map((value) => String(value).trim()).filter(Boolean)
    : [];
  const allowed = configured.length ? configured : DEFAULT_FRONTEND_ORIGINS;
  return allowed.includes(origin);
}
