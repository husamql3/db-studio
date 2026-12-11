/**
 * How long a driver waits to open one connection. A serverless database waking from idle (Neon,
 * Supabase, PlanetScale, Aurora Serverless, Azure SQL) or a distant region with TLS can take
 * several seconds to accept one; at 2 s those users saw every request fail with a connect timeout.
 */
export const CONNECT_TIMEOUT_MS = 10_000;

/**
 * How long opening a connection may take before it fails: the connect, then the first query. Longer
 * than CONNECT_TIMEOUT_MS, so a slow connect fails with the driver's own message. ClickHouse's HTTP
 * client has no connect timeout, only one for the whole request, so its slow connect ends here.
 */
export const STARTUP_TIMEOUT_MS = CONNECT_TIMEOUT_MS + 5_000;

/** How long one request to an engine reached over HTTP (ClickHouse, Cloudflare D1) may take. */
export const REQUEST_TIMEOUT_MS = 30_000;

/** Connections one pool holds at most, and how long an idle one stays open. */
export const POOL_MAX = 10;
export const POOL_IDLE_MS = 30_000;
