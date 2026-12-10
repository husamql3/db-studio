/**
 * How long a driver waits to open one connection. A serverless database waking from idle (Neon,
 * Supabase, PlanetScale, Aurora Serverless, Azure SQL) or a distant region with TLS can take
 * several seconds to accept one; at 2 s those users saw every request fail with a connect timeout.
 */
export const CONNECT_TIMEOUT_MS = 10_000;

/** Connections one pool holds at most, and how long an idle one stays open. */
export const POOL_MAX = 10;
export const POOL_IDLE_MS = 30_000;
