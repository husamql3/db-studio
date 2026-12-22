/**
 * Editing a SQL Server column through PATCH /tables/:table/columns/:column. Ways it went wrong:
 * - the edit form sends the column's type label (`boolean` for BIT), which T-SQL has no type
 *   for, so saving a BIT column unchanged failed
 * - `text` became the legacy TEXT type, not NVARCHAR(MAX) as CREATE TABLE writes it
 * - a `true` DEFAULT was written as-is, which T-SQL refuses; a BIT default is 1
 *
 * It runs against the SQL Server at MSSQL_TEST_URL, on a table of its own in dbo that it drops
 * afterwards. Without MSSQL_TEST_URL it is skipped.
 */
import { randomUUID } from "node:crypto";
import type { AlterColumnSchemaType } from "@db-studio/shared/types";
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
const TABLE = `dbstudio_test_alter_${randomUUID().slice(0, 8)}`;

describe.skipIf(!ADMIN_URL)("SQL Server column edits", () => {
	const url = new URL(ADMIN_URL ?? "mssql://localhost/master");
	const db = url.pathname.slice(1);
	let admin: sql.ConnectionPool;

	const alter = (columnName: string, body: AlterColumnSchemaType) =>
		createServer().app.handle(
			new Request(
				new URL(
					`/api/mssql/tables/${TABLE}/columns/${columnName}?db=${db}`,
					"http://localhost",
				),
				{
					method: "PATCH",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				},
			),
		);

	const column = async (columnName: string) =>
		(
			await admin.query(`
				SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLUMN_DEFAULT
				FROM INFORMATION_SCHEMA.COLUMNS
				WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = '${TABLE}' AND COLUMN_NAME = '${columnName}'
			`)
		).recordset[0];

	beforeAll(async () => {
		admin = await new sql.ConnectionPool({
			server: url.hostname,
			port: Number(url.port || 1433),
			user: decodeURIComponent(url.username),
			password: decodeURIComponent(url.password),
			database: db,
			options: { encrypt: false, trustServerCertificate: true },
		}).connect();

		await admin.query(
			`CREATE TABLE dbo.${TABLE} (id INT PRIMARY KEY, active BIT NOT NULL DEFAULT 0, remark VARCHAR(20))`,
		);

		await loadDriver("mssql");
		registerConnection("mssql-alter-column", createConnection(ADMIN_URL ?? ""));
	});

	afterAll(async () => {
		await closeAllConnections();
		await admin.query(`DROP TABLE IF EXISTS dbo.${TABLE};`);
		await admin.close();
	});

	it("saves a BIT column under its `boolean` label, with a `true` default", async () => {
		const response = await alter("active", {
			columnType: "boolean",
			isNullable: false,
			defaultValue: "true",
		});

		expect(response.status).toBe(200);
		expect(await column("active")).toEqual({
			DATA_TYPE: "bit",
			CHARACTER_MAXIMUM_LENGTH: null,
			IS_NULLABLE: "NO",
			COLUMN_DEFAULT: "((1))",
		});
	});

	it("makes a `text` column NVARCHAR(MAX), as CREATE TABLE does", async () => {
		const response = await alter("remark", { columnType: "text", isNullable: true });

		expect(response.status).toBe(200);
		expect(await column("remark")).toEqual({
			DATA_TYPE: "nvarchar",
			CHARACTER_MAXIMUM_LENGTH: -1,
			IS_NULLABLE: "YES",
			COLUMN_DEFAULT: null,
		});
	});
});
