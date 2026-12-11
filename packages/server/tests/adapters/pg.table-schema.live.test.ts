/**
 * The schema tab offers a PostgreSQL table's DDL to copy. Run in another session, that text must
 * create the same table again. Ways it went wrong:
 * - a mixed-case or reserved-word table or column name was written unquoted, so the text did not run
 * - a composite foreign key named only its first referenced column, and its own columns twice
 * - a foreign key to a table of another schema named that table without its schema
 *
 * It runs against the PostgreSQL at PG_TEST_URL, in schemas of its own that it drops afterwards.
 * Without PG_TEST_URL it is skipped.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { loadDriver } from "@/drivers.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

const ADMIN_URL = process.env.PG_TEST_URL;
const run = randomUUID().slice(0, 8);
const SCHEMA = `dbstudio_ddl_${run}`;

// Mixed case, so it is never on a session's default search_path by accident.
const OTHER_SCHEMA = `DbStudio Ref ${run}`;

describe.skipIf(!ADMIN_URL)("PostgreSQL table DDL", () => {
	const db = new URL(ADMIN_URL ?? "postgresql://localhost/postgres").pathname.slice(1);
	// A session on the default search_path, as the user's own client would be.
	let admin: pg.Client;

	const ddlOf = async (tableName: string) => {
		const response = await createServer().app.handle(
			new Request(
				new URL(
					`/api/pg/tables/${encodeURIComponent(tableName)}/schema?db=${db}&schemaName=${SCHEMA}`,
					"http://localhost",
				),
			),
		);

		expect(response.status).toBe(200);

		return ((await response.json()) as { data: { schema: string } }).data.schema;
	};

	/** What makes the table what it is: its columns, constraints and indexes, as PostgreSQL writes them. */
	const shapeOf = async (tableName: string) => {
		const table = `"${SCHEMA}"."${tableName}"`;

		const { rows: columns } = await admin.query(
			`SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull,
				pg_get_expr(d.adbin, d.adrelid) AS "default"
			FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
			WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`,
			[table],
		);

		const { rows: constraints } = await admin.query(
			`SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint
			WHERE conrelid = $1::regclass ORDER BY conname`,
			[table],
		);

		const { rows: indexes } = await admin.query(
			`SELECT pg_get_indexdef(indexrelid) AS definition FROM pg_index
			WHERE indrelid = $1::regclass ORDER BY 1`,
			[table],
		);

		return { columns, constraints, indexes };
	};

	/** Drops the table and runs its DDL in the admin session: the table it makes must match. */
	const expectRecreated = async (tableName: string) => {
		const ddl = await ddlOf(tableName);
		const before = await shapeOf(tableName);

		await admin.query(`DROP TABLE "${SCHEMA}"."${tableName}"`);
		await admin.query(ddl);

		expect(await shapeOf(tableName)).toEqual(before);
	};

	beforeAll(async () => {
		admin = new pg.Client({ connectionString: ADMIN_URL });
		await admin.connect();

		await admin.query(`
			CREATE SCHEMA "${SCHEMA}";
			CREATE SCHEMA "${OTHER_SCHEMA}";
			CREATE TABLE "${SCHEMA}"."Mixed Case" (
				"Id" integer PRIMARY KEY,
				"select" varchar(40) NOT NULL DEFAULT 'x',
				"UserName" numeric(10, 2) UNIQUE
			);
			CREATE INDEX "Mixed Index" ON "${SCHEMA}"."Mixed Case" ("select");
			CREATE TABLE "${SCHEMA}".parent (org integer, code integer, PRIMARY KEY (org, code));
			CREATE TABLE "${SCHEMA}".child (
				id integer PRIMARY KEY,
				org integer,
				code integer,
				CONSTRAINT child_parent_fk FOREIGN KEY (org, code) REFERENCES "${SCHEMA}".parent (org, code)
			);
			CREATE TABLE "${OTHER_SCHEMA}".referenced (id integer PRIMARY KEY);
			CREATE TABLE "${SCHEMA}".referencing (
				id integer PRIMARY KEY,
				ref_id integer REFERENCES "${OTHER_SCHEMA}".referenced (id)
			);
		`);

		await loadDriver("pg");
		registerConnection("pg-table-schema", createConnection(ADMIN_URL ?? ""));
	});

	afterAll(async () => {
		await closeAllConnections();
		await admin.query(
			`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE; DROP SCHEMA IF EXISTS "${OTHER_SCHEMA}" CASCADE;`,
		);
		await admin.end();
	});

	it("quotes mixed-case and reserved-word names", async () => {
		await expectRecreated("Mixed Case");
	});

	it("keeps every column of a composite foreign key", async () => {
		await expectRecreated("child");
	});

	it("names the schema of a table a foreign key references", async () => {
		await expectRecreated("referencing");
	});
});
