import type { Pool } from "mysql2/promise";
import type { ConnectionUrl } from "@/connection-url.js";
import { loadDriver } from "@/drivers.js";
import { writeOperationalLog } from "@/operational-log.js";
import { CONNECT_TIMEOUT_MS } from "./connect-timeout.js";
import { openOnce } from "./open-once.js";

// mysql2 cannot fall back to plaintext, so "preferred" keeps its default: no TLS.
const PLAINTEXT = ["disable", "disabled", "false", "0", "prefer", "preferred"];
const ENCRYPT = ["require", "required"];
const VERIFY = ["true", "1", "verify-ca", "verify_ca", "verify-full", "verify_identity"];

/**
 * The TLS options a MySQL URL asks for through `sslmode`, `ssl-mode` or `ssl`. A TiDB Cloud host
 * (which only accepts TLS) is verified unless the URL turns TLS off; a local TiDB stays plaintext.
 */
const mysqlSsl = ({ params, host }: ConnectionUrl) => {
	const mode = (
		params.get("sslmode") ??
		params.get("ssl-mode") ??
		params.get("ssl")
	)?.toLowerCase();

	if (mode === undefined) {
		return host.endsWith(".tidbcloud.com") ? { rejectUnauthorized: true } : undefined;
	}

	if (PLAINTEXT.includes(mode)) return undefined;

	if (ENCRYPT.includes(mode)) return { rejectUnauthorized: false };

	if (VERIFY.includes(mode)) return { rejectUnauthorized: true };

	throw new Error(
		`Unsupported sslmode "${mode}". Use disable, preferred, require, verify-ca or verify-full.`,
	);
};

export const mysqlConnector = (url: ConnectionUrl, readOnly: boolean) => {
	const pools = openOnce(async (database: string): Promise<Pool> => {
		const { createPool } = await loadDriver("mysql");

		const pool = createPool({
			host: url.host,
			port: url.port,
			user: url.user,
			password: url.password,
			database: database || url.database || undefined,
			waitForConnections: true,
			connectionLimit: 10,
			idleTimeout: 30000,
			connectTimeout: CONNECT_TIMEOUT_MS,
			multipleStatements: false,
			ssl: mysqlSsl(url),
		});

		// mysql2 queues commands per connection, so these run before the connection's first query.
		pool.pool.on("connection", (connection) => {
			// MySQL 8 serves table sizes from a cache refreshed once a day, so a table emptied this
			// morning would still report its old size. MariaDB and TiDB keep no such cache and
			// reject the variable, which is harmless.
			connection.query("SET SESSION information_schema_stats_expiry = 0", () => {});

			// A connection that cannot be made read-only is dropped instead of writing.
			if (readOnly)
				connection.query("SET SESSION TRANSACTION READ ONLY", (error) => {
					if (error) connection.destroy();
				});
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
			const closing = (await pools.drain()).map(async (pool) => {
				await pool.end();
				writeOperationalLog("info", "db_pool_closed", { db_type: "mysql" });
			});

			await Promise.all(closing);
		},
	};
};
