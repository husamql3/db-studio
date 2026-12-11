/**
 * db-studio shows and edits the tables of SQL Server's dbo schema. A login whose default schema
 * is another one resolves an unqualified name there first, so every statement must name dbo, or
 * the tables it reads and writes are not the ones it lists. Ways this can go wrong:
 * - a table created through db-studio lands in the login's schema, so the list never shows it
 *   (read from the catalog, not the list: other runs create and drop dbo tables while it reads)
 * - the grid of a dbo table shows the rows of a same-named table in the login's schema
 * - a row added to a dbo table is written to the same-named table in the login's schema
 *
 * It runs against the SQL Server at MSSQL_TEST_URL (a login that may create logins, such as sa),
 * in a schema and login of its own that it drops afterwards. Without MSSQL_TEST_URL it is skipped.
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

// Logins are server-wide: per-run names mean cleanup drops only what this run created.
const LOGIN = `dbstudio_test_${run}`;
const SCHEMA = `dbstudio_alt_${run}`;
const PASSWORD = "Test!schema1";

describe.skipIf(!ADMIN_URL)("SQL Server login with another default schema", () => {
	const url = new URL(ADMIN_URL ?? "mssql://localhost/master");
	const db = url.pathname.slice(1);
	let admin: sql.ConnectionPool;

	const call = async (method: string, path: string, body?: string) => {
		const response = await createServer().app.handle(
			new Request(new URL(`/api/mssql${path}`, "http://localhost"), {
				method,
				headers: { "Content-Type": "application/json" },
				body,
			}),
		);

		return { status: response.status, body: await response.json() };
	};

	const dropAll = async () => {
		await admin.query(`
			DROP TABLE IF EXISTS dbo.dbstudio_test_shadowed_${run},
				[${SCHEMA}].dbstudio_test_shadowed_${run}, dbo.dbstudio_test_created_${run},
				[${SCHEMA}].dbstudio_test_created_${run};
			IF SCHEMA_ID('${SCHEMA}') IS NOT NULL EXEC('DROP SCHEMA [${SCHEMA}]');
			IF USER_ID('${LOGIN}') IS NOT NULL DROP USER [${LOGIN}];
			IF SUSER_ID('${LOGIN}') IS NOT NULL DROP LOGIN [${LOGIN}];
		`);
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
			CREATE LOGIN [${LOGIN}] WITH PASSWORD = '${PASSWORD}', CHECK_POLICY = OFF;
			EXEC('CREATE SCHEMA [${SCHEMA}]');
			CREATE USER [${LOGIN}] FOR LOGIN [${LOGIN}] WITH DEFAULT_SCHEMA = [${SCHEMA}];
			ALTER ROLE db_owner ADD MEMBER [${LOGIN}];
			CREATE TABLE dbo.dbstudio_test_shadowed_${run} (id INT PRIMARY KEY, name NVARCHAR(10));
			CREATE TABLE [${SCHEMA}].dbstudio_test_shadowed_${run} (id INT PRIMARY KEY, name NVARCHAR(10));
			INSERT INTO dbo.dbstudio_test_shadowed_${run} VALUES (1, 'dbo');
			INSERT INTO [${SCHEMA}].dbstudio_test_shadowed_${run} VALUES (1, 'other');
		`);

		const loginUrl = new URL(url);
		loginUrl.username = LOGIN;
		loginUrl.password = encodeURIComponent(PASSWORD);
		await loadDriver("mssql");
		registerConnection("mssql-default-schema", createConnection(loginUrl.toString()));
	});

	afterAll(async () => {
		await closeAllConnections();
		await dropAll();
		await admin.close();
	});

	it("creates a table in dbo, the schema it lists", async () => {
		const tableName = `dbstudio_test_created_${run}`;

		const created = await call(
			"POST",
			`/tables?db=${db}`,
			JSON.stringify({
				tableName,
				fields: [
					{ columnName: "id", columnType: "int", isPrimaryKey: true },
					{ columnName: "name", columnType: "nvarchar(10)" },
				],
			}),
		);

		expect(created.status).toBe(200);

		const { recordset } = await admin.query(
			`SELECT SCHEMA_NAME(schema_id) AS schemaName FROM sys.tables WHERE name = '${tableName}'`,
		);

		expect(recordset).toEqual([{ schemaName: "dbo" }]);
	});

	it("reads and writes the dbo table it lists, not the same-named one", async () => {
		const tableName = `dbstudio_test_shadowed_${run}`;

		const added = await call(
			"POST",
			`/records?db=${db}`,
			JSON.stringify({ tableName, data: { id: 2, name: "added" } }),
		);

		expect(added.status).toBe(200);

		const page = await call("GET", `/tables/${tableName}/data?db=${db}&limit=10`);

		expect(page.body.data.data.map((row: { name: string }) => row.name)).toEqual([
			"dbo",
			"added",
		]);
	});
});
