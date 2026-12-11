/**
 * What db-studio reads from SQL Server's catalog about a table. Ways it went wrong:
 * - a composite foreign key listed each of its columns once per referenced column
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

describe.skipIf(!ADMIN_URL)("SQL Server catalog reads", () => {
	const url = new URL(ADMIN_URL ?? "mssql://localhost/master");
	const db = url.pathname.slice(1);
	let admin: sql.ConnectionPool;

	const get = async <T>(path: string) => {
		const response = await createServer().app.handle(
			new Request(new URL(`/api/mssql${path}?db=${db}`, "http://localhost")),
		);

		expect(response.status).toBe(200);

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
		`);

		await loadDriver("mssql");
		registerConnection("mssql-catalog", createConnection(ADMIN_URL ?? ""));
	});

	afterAll(async () => {
		await closeAllConnections();
		await admin.query(`DROP TABLE IF EXISTS dbo.${CHILD}, dbo.${PARENT};`);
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
});
