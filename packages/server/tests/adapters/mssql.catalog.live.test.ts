/**
 * What db-studio reads from SQL Server's catalog about a table. Ways it went wrong:
 * - a composite foreign key listed each of its columns once per referenced column
 * - the table DDL gave every numeric type a precision (int(10,0)) and text a length, so it did
 *   not run, and it dropped the fractional seconds of datetime2, datetimeoffset and time
 *
 * It runs against the SQL Server at MSSQL_TEST_URL, on tables of its own in dbo that it drops
 * afterwards. Without MSSQL_TEST_URL it is skipped.
 */
import { randomUUID } from "node:crypto";
import sql from "mssql";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { loadDriver } from "@/drivers.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

const ADMIN_URL = process.env.MSSQL_TEST_URL;
const run = randomUUID().slice(0, 8);
const PARENT = `dbstudio_test_parent_${run}`;
const CHILD = `dbstudio_test_child_${run}`;
const TYPES = `dbstudio_test_types_${run}`;
const TYPES_COPY = `dbstudio_test_types_copy_${run}`;

describe.skipIf(!ADMIN_URL)("SQL Server catalog reads", () => {
	const url = new URL(ADMIN_URL ?? "mssql://localhost/master");
	const db = url.pathname.slice(1);
	let admin: sql.ConnectionPool;

	const get = async <T>(path: string) => {
		const response = await createServer().app.handle(
			new Request(new URL(`/api/mssql${path}?db=${db}`, "http://localhost")),
		);

		expect(response.status).toBe(200);

		// SAFETY: the status is 200, and every 200 answer of the API carries its result in `data`.
		return ((await response.json()) as { data: T }).data;
	};

	beforeAll(async () => {
		admin = await new sql.ConnectionPool({
			server: url.hostname,
			port: Number(url.port || 1433),
			user: decodeURIComponent(url.username),
			password: decodeURIComponent(url.password),
			database: db,
			options: { encrypt: false, trustServerCertificate: true },
		}).connect();

		await admin.query(`
			CREATE TABLE dbo.${PARENT} (org INT NOT NULL, code INT NOT NULL, PRIMARY KEY (org, code));
			CREATE TABLE dbo.${CHILD} (
				id INT PRIMARY KEY,
				org INT,
				code INT,
				FOREIGN KEY (org, code) REFERENCES dbo.${PARENT} (org, code)
			);
			CREATE TABLE dbo.${TYPES} (
				i INT NOT NULL DEFAULT 0, bi BIGINT, si SMALLINT, ti TINYINT, b BIT,
				m MONEY, sm SMALLMONEY, r REAL, f FLOAT, d DECIMAL(10, 2), n NUMERIC(18, 4),
				c CHAR(10), vc VARCHAR(20), vm VARCHAR(MAX), nc NCHAR(10), nvc NVARCHAR(30),
				nvm NVARCHAR(MAX), bin BINARY(16), vb VARBINARY(MAX), t TEXT, nt NTEXT, img IMAGE,
				x XML, u UNIQUEIDENTIFIER DEFAULT NEWID(), dt DATETIME DEFAULT GETDATE(),
				sdt SMALLDATETIME, dt2 DATETIME2(3), dto DATETIMEOFFSET(0), tm TIME(4), dd DATE
			);
		`);

		await loadDriver("mssql");
		registerConnection("mssql-catalog", createConnection(ADMIN_URL ?? ""));
	});

	afterAll(async () => {
		await closeAllConnections();
		await admin.query(
			`DROP TABLE IF EXISTS dbo.${CHILD}, dbo.${PARENT}, dbo.${TYPES}, dbo.${TYPES_COPY};`,
		);
		await admin.close();
	});

	it("lists each column of a composite foreign key once, with its own referenced column", async () => {
		const columns = await get<
			Array<{
				columnName: string;
				isPrimaryKey: boolean;
				isForeignKey: boolean;
				referencedTable: string | null;
				referencedColumn: string | null;
			}>
		>(`/tables/${CHILD}/columns`);

		expect(
			columns.map((c) => [
				c.columnName,
				c.isPrimaryKey,
				c.isForeignKey,
				c.referencedTable,
				c.referencedColumn,
			]),
		).toEqual([
			["id", true, false, null, null],
			["org", false, true, PARENT, "org"],
			["code", false, true, PARENT, "code"],
		]);
	});

	// The DDL runs under another name, so other test files listing tables never see one vanish.
	it("writes table DDL that recreates every column type as it was", async () => {
		const definition = async (tableName: string) =>
			(
				await admin.query(`
					SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION,
						NUMERIC_SCALE, DATETIME_PRECISION, IS_NULLABLE, COLUMN_DEFAULT
					FROM INFORMATION_SCHEMA.COLUMNS
					WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = '${tableName}'
					ORDER BY ORDINAL_POSITION
				`)
			).recordset;

		const { schema } = await get<{ schema: string }>(`/tables/${TYPES}/schema`);

		await admin.query(schema.replace(`[${TYPES}]`, `[${TYPES_COPY}]`));

		expect(await definition(TYPES_COPY)).toEqual(await definition(TYPES));
	});
});
