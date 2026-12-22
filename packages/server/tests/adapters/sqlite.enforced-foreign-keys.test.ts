/**
 * Editing a SQLite column rebuilds the table, and its DROP TABLE fires the foreign-key actions of
 * every table that references it unless the client can turn foreign keys off. Cloudflare D1
 * cannot, so there the edit is refused. Ways this can go wrong:
 * - the rebuild runs anyway, and ON DELETE CASCADE empties the referencing table
 * - a table that no other table references is refused too
 *
 * It runs a real SQLite file through a client that reports, as D1's does, that it cannot turn
 * foreign keys off.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SqliteAdapter } from "@/adapters/sqlite/sqlite.adapter.js";
import {
	closeAllConnections,
	connector,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

const dir = mkdtempSync(path.join(tmpdir(), "db-studio-enforced-fks-"));
const adapter = new SqliteAdapter();

beforeAll(async () => {
	const connection = createConnection(`sqlite://${path.join(dir, "enforced.sqlite")}`);

	if (connection.dbType !== "sqlite") throw new Error("Expected a SQLite connection");

	registerConnection("enforced-foreign-keys", {
		...connection,
		connector: {
			...connection.connector,
			client: async () => ({
				...(await connection.connector.client()),
				canSuspendForeignKeys: false,
			}),
		},
	});

	await (
		await connector("sqlite").client()
	).batch(
		[
			"CREATE TABLE parents (id INTEGER PRIMARY KEY, name TEXT)",
			"CREATE TABLE kids (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parents(id) ON DELETE CASCADE)",
			"CREATE TABLE loners (id INTEGER PRIMARY KEY, name TEXT)",
			"INSERT INTO parents VALUES (1, 'Ada')",
			"INSERT INTO kids VALUES (10, 1)",
			"INSERT INTO loners VALUES (1, 'Linus')",
		],
		"write",
	);
});

afterAll(async () => {
	await closeAllConnections();
	rmSync(dir, { recursive: true, force: true });
});

const kids = async () =>
	(await (await connector("sqlite").client()).execute("SELECT id FROM kids")).rows.length;

describe("SQLite client that cannot turn foreign keys off", () => {
	it("refuses to edit a column of a referenced table, and keeps the referencing rows", async () => {
		await expect(
			adapter.alterColumn({
				db: "main",
				tableName: "parents",
				columnName: "name",
				columnType: "TEXT",
				isNullable: false,
			}),
		).rejects.toMatchObject({
			status: 400,
			message: expect.stringContaining('"kids" references'),
		});
		expect(await kids()).toBe(1);
	});

	it("edits a column of a table nothing references", async () => {
		await adapter.alterColumn({
			db: "main",
			tableName: "loners",
			columnName: "name",
			columnType: "TEXT",
			isNullable: false,
		});

		const columns = await adapter.getTableColumns({ db: "main", tableName: "loners" });

		expect(columns.find((c) => c.columnName === "name")?.isNullable).toBe(false);
	});
});
