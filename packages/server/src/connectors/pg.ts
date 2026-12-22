import type { Pool } from "pg";
import type { ConnectionUrl } from "@/connection-url.js";
import { loadDriver } from "@/drivers.js";
import { errorFields, writeOperationalLog } from "@/operational-log.js";
import { CONNECT_TIMEOUT_MS, POOL_IDLE_MS, POOL_MAX } from "./limits.js";
import { openOnce } from "./open-once.js";

/**
 * The URL pg opens: `database` as its path (the name is literal, so it is encoded), and the
 * URL's `sslmode`, else `PGSSLMODE`, read the way libpq reads it.
 *
 * pg 8 reads `require`, `prefer` and `verify-ca` as `verify-full`, so `sslmode=require` refused
 * the certificates of RDS, Heroku, DigitalOcean, Render and self-signed servers, and printed a
 * warning. `uselibpqcompat` gives libpq's meaning instead (`require` encrypts without verifying
 * the certificate; `verify-ca` checks it against `sslrootcert`, not the host name), and keeps
 * `sslrootcert`, `sslcert` and `sslkey`. `prefer` encrypts without verifying, as libpq does with
 * a server that offers TLS; pg cannot fall back to plaintext, so a server without TLS refuses it,
 * rather than the password crossing in clear. pg's own `no-verify` is libpq's `require`, and
 * `verify-ca` with no `sslrootcert` keeps pg's `verify-full` against the system CAs, which libpq
 * would refuse outright.
 */
const driverUrl = (url: ConnectionUrl, database: string) => {
	const target = new URL(url.driverUrl);

	if (database) target.pathname = `/${encodeURIComponent(database)}`;

	const params = target.searchParams;
	const mode = params.get("sslmode") ?? process.env.PGSSLMODE;

	if (mode) {
		const libpqMode =
			mode === "no-verify"
				? "require"
				: mode === "verify-ca" && !params.has("sslrootcert")
					? "verify-full"
					: mode;

		params.set("sslmode", libpqMode);
		params.set("uselibpqcompat", "true");
	}

	return target.toString();
};

/**
 * SQL that holds when `column` names a user schema: not PostgreSQL's catalogs, TOAST or temporary
 * schemas, nor CockroachDB's.
 */
export const pgUserSchema = (column: string) =>
	`${column} NOT IN ('pg_catalog', 'information_schema', 'crdb_internal', 'pg_extension')
	AND ${column} NOT LIKE 'pg_toast%'
	AND ${column} NOT LIKE 'pg_temp%'`;

export const pgConnector = (url: ConnectionUrl, readOnly: boolean) => {
	const pools = openOnce(async (database: string): Promise<Pool> => {
		const { Pool } = await loadDriver("pg");

		// The tables list spans every user schema, but the SQL the adapters
		// build refers to tables by bare name, so a table outside "public" is
		// listed yet every query against it fails with "relation does not
		// exist". Widen search_path on each new connection.
		//
		// The pool awaits onConnect before handing the client out, so the
		// caller's first query cannot overlap the SET (pg deprecates queuing a
		// query on a busy client). "public" stays first so it keeps winning a
		// name collision. A single set_config() rather than a DO
		// block, because CockroachDB does not run PL/pgSQL.
		const pool = new Pool({
			connectionString: driverUrl(url, database),
			max: POOL_MAX,
			idleTimeoutMillis: POOL_IDLE_MS,
			connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
			onConnect: async (client) => {
				// shortcut: a transaction-mode pooler (PgBouncer, Neon -pooler, Supabase :6543) can
				// run later queries on a server connection that never got this SET; connect directly
				// for a guaranteed read-only session, or wrap each request in BEGIN READ ONLY.
				// Unlike search_path below, a failure here fails the connection instead of allowing writes.
				if (readOnly) await client.query("SET default_transaction_read_only = on");
				await client
					.query(
						`SELECT set_config(
							'search_path',
							COALESCE(
								'public, ' || string_agg(quote_ident(nspname), ', ' ORDER BY nspname),
								current_setting('search_path')
							),
							false
						)
						FROM pg_namespace
						WHERE nspname <> 'public' AND ${pgUserSchema("nspname")};`,
					)
					.then(
						() => {},
						(err: Error) => {
							writeOperationalLog("warn", "db_search_path_widen_failed", {
								db_type: "pg",
								...errorFields(err),
							});
						},
					);
			},
		});

		pool.on("error", (err) => {
			writeOperationalLog("error", "db_pool_error", { db_type: "pg", ...errorFields(err) });
		});

		return pool;
	});

	return {
		/** The pool for `database`, or for the URL's own database. */
		pool: (database = "") => pools.get(database),
		ping: async () => {
			await (await pools.get("")).query("SELECT 1");
		},
		close: async () => {
			await Promise.all((await pools.drain()).map((pool) => pool.end()));
		},
	};
};
