import type { Pool } from "oracledb";
import type { ConnectionUrl } from "@/connection-url.js";
import { loadDriver } from "@/drivers.js";
import { CONNECT_TIMEOUT_MS, POOL_MAX } from "./limits.js";
import { openOnce } from "./open-once.js";

export const ORACLE_DATE_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS';
export const ORACLE_TIMESTAMP_FORMAT = `${ORACLE_DATE_FORMAT}.FF9`;
export const ORACLE_TIMESTAMP_TZ_FORMAT = `${ORACLE_TIMESTAMP_FORMAT}TZH:TZM`;

/** Every session reads and writes dates and numbers in these formats, which the adapter converts. */
const SESSION_FORMATS = `ALTER SESSION SET NLS_DATE_FORMAT = '${ORACLE_DATE_FORMAT}' NLS_TIMESTAMP_FORMAT = '${ORACLE_TIMESTAMP_FORMAT}' NLS_TIMESTAMP_TZ_FORMAT = '${ORACLE_TIMESTAMP_TZ_FORMAT}' NLS_NUMERIC_CHARACTERS = '.,'`;

/**
 * One pool for the service in the URL (`oracle://user:pass@host:1521/SERVICE`): an Oracle
 * service is a single database, so no request selects another pool.
 */
export const oracleConnector = (url: ConnectionUrl) => {
	const pools = openOnce(async (): Promise<Pool> => {
		const oracledb = await loadDriver("oracle");

		return oracledb.createPool({
			user: url.user,
			password: url.password,
			connectString: `${url.host}:${url.port}/${url.database}`,
			poolMin: 0,
			poolMax: POOL_MAX,
			// In seconds.
			connectTimeout: CONNECT_TIMEOUT_MS / 1000,
			// LTZ values are projected in the session zone; pin it so pooled connections agree.
			sessionCallback: (connection, _tag, done) => {
				connection
					.execute("ALTER SESSION SET TIME_ZONE = '+00:00'")
					.then(() => connection.execute(SESSION_FORMATS))
					.then(() => done(), done);
			},
		});
	});

	return {
		pool: pools.get,
		ping: async () => {
			const connection = await (await pools.get()).getConnection();
			await connection.execute("SELECT 1 FROM dual").finally(() => connection.close());
		},
		close: async () => {
			await Promise.all((await pools.drain()).map((pool) => pool.close(0)));
		},
	};
};
