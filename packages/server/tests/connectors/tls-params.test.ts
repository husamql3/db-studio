/**
 * The TLS settings MySQL and SQL Server drivers receive from a connection URL's query string.
 *
 * Failure modes:
 * 1. `sslmode`/`ssl-mode`/`ssl` is ignored, so TiDB Cloud, PlanetScale, Aiven and RDS with
 *    `require_secure_transport=ON` refuse the plaintext connection.
 * 2. A TiDB Cloud URL connects without TLS, which it refuses; or a local TiDB is forced onto TLS.
 * 3. A typo in `sslmode` silently connects without TLS.
 * 4. `?encrypt=true` is ignored, so Azure SQL refuses the connection.
 * 5. Encrypting trusts any certificate unless `trustServerCertificate=true` asks for it.
 */
import { describe, expect, it, vi } from "vitest";

type Received = {
	ssl?: { rejectUnauthorized: boolean };
	options?: { encrypt: boolean; trustServerCertificate: boolean };
};

const received: Received[] = [];

vi.mock("mysql2/promise", () => ({
	createPool: (config: Received) => {
		received.push(config);

		return { pool: { on: () => {} } };
	},
}));

vi.mock("mssql", () => ({
	default: {
		ConnectionPool: class {
			constructor(config: Received) {
				received.push(config);
			}
			connect() {
				return Promise.resolve({ on: () => {} });
			}
		},
	},
}));

const { parseConnectionUrl } = await import("@/connection-url.js");
const { CONNECTORS } = await import("@/connectors/index.js");

const driverConfig = async (url: string) => {
	received.length = 0;
	const parsed = parseConnectionUrl(url);

	await (parsed.dbType === "mssql"
		? CONNECTORS.mssql(parsed).pool()
		: CONNECTORS.mysql(parsed, false).pool());

	return received[0];
};

describe("MySQL TLS", () => {
	it.each([
		["mysql://u:p@h/db", undefined],
		["mysql://u:p@h/db?sslmode=disable", undefined],
		["mysql://u:p@h/db?sslmode=preferred", undefined],
		["mysql://u:p@h/db?sslmode=require", { rejectUnauthorized: false }],
		["mysql://u:p@h/db?ssl-mode=REQUIRED", { rejectUnauthorized: false }],
		["mysql://u:p@h/db?sslmode=verify-ca", { rejectUnauthorized: true }],
		["mysql://u:p@h/db?sslmode=verify-full", { rejectUnauthorized: true }],
		["mysql://u:p@h/db?ssl=true", { rejectUnauthorized: true }],
		["tidb://u:p@gateway01.us-east-1.prod.aws.tidbcloud.com/db", { rejectUnauthorized: true }],
		[
			"mysql://u:p@gateway01.us-east-1.prod.aws.tidbcloud.com/db",
			{ rejectUnauthorized: true },
		],
		["tidb://u:p@gateway01.us-east-1.prod.aws.tidbcloud.com/db?ssl=false", undefined],
		["tidb://root@localhost:4000/test", undefined],
	])("%s", async (url, ssl) => {
		expect((await driverConfig(url)).ssl).toEqual(ssl);
	});

	it("refuses an sslmode it does not know instead of connecting in plaintext", async () => {
		await expect(driverConfig("mysql://u:p@h/db?sslmode=requried")).rejects.toThrow(
			/Unsupported sslmode "requried"/,
		);
	});
});

describe("SQL Server TLS", () => {
	it.each([
		["mssql://u:p@h/db", { encrypt: false, trustServerCertificate: true }],
		["sqlserver://u:p@h/db?encrypt=true", { encrypt: true, trustServerCertificate: false }],
		[
			"mssql://u:p@h/db?encrypt=true&trustServerCertificate=true",
			{ encrypt: true, trustServerCertificate: true },
		],
		["mssql://u:p@h/db?Encrypt=False", { encrypt: false, trustServerCertificate: true }],
		[
			"mssql://u:p@h/db?trustservercertificate=false",
			{ encrypt: false, trustServerCertificate: false },
		],
	])("%s", async (url, tls) => {
		expect((await driverConfig(url)).options).toMatchObject(tls);
	});
});
