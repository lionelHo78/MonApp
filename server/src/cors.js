export function originAllowed(origin, config) {
  if (!origin) return true;
  if (config.corsOrigins.includes(origin)) return true;
  if (!config.production) {
    try {
      const url = new URL(origin);
      if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}
