/**
 * Runs SqliteAdapter against a real libSQL file database opened through its connector.
 * Failure modes:
 * - a `sqlite://` path containing a space is not turned into a valid file: URL, so nothing opens
 * - type affinity mapping sends BLOB/DATETIME columns to the wrong cell variant
 * - an export drops the column names; an empty table fails instead of exporting its header,
 *   or a missing table answers 500 instead of 404
 * - deleteTable drops a table that other tables reference instead of reporting fkViolation
 * - deleteRecords on a referenced row surfaces a 500 instead of fkViolation with the child rows
 * - getTableColumns loses the FK target or the PK flag (live mode and the FK picker need both),
 *   or reports no target column for a key that references the parent's primary key implicitly
 * - renameTable breaks on a table name containing a double quote
 * - alterColumn's table rebuild drops UNIQUE, CHECK, COLLATE, AUTOINCREMENT or a generated
 *   column, on the edited column or any other
 * - alterColumn keeps the edited column's old NOT NULL or DEFAULT
 * - a `)` inside a comment in the CREATE TABLE ends a column early, so the edit is refused
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SqliteAdapter } from "@/adapters/sqlite/sqlite.adapter.js";
import { openEngine } from "../engine.js";

type Engine = Awaited<ReturnType<typeof openEngine>>;

const adapter = new SqliteAdapter();
let exec: Engine["exec"];
let select: Engine["rows"];
let close: Engine["close"];

beforeAll(async () => {
	({ exec, rows: select, close } = await openEngine("sqlite", "my db.sqlite"));

	await exec(
		"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)",
		"CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id))",
		"INSERT INTO users VALUES (1, 'Ada'), (2, 'Linus')",
		"INSERT INTO orders VALUES (10, 1)",
	);
});

afterAll(() => close());

describe("SqliteAdapter", () => {
	it("maps declared column types to cell variants by their affinity", async () => {
		await exec(
			"CREATE TABLE kinds (a INTEGER, b varchar(255), c blob, d boolean, e json, f datetime, g unknown_type)",
		);

		const cols = await adapter.getTableColumns({ db: "main", tableName: "kinds" });

		expect(Object.fromEntries(cols.map((c) => [c.columnName, c.dataType]))).toEqual({
			a: "number",
			b: "text",
			c: "text",
			d: "boolean",
			e: "json",
			f: "date",
			g: "text",
		});
	});

	it("labels a REAL-affinity column as the number its cells hold", async () => {
		await exec("CREATE TABLE reals (a FLOAT4, b FLOAT8, c BINARY_DOUBLE, d DOUBLE PRECISION)");

		const cols = await adapter.getTableColumns({ db: "main", tableName: "reals" });

		expect(cols.map((c) => [c.columnName, c.dataTypeLabel, c.dataType])).toEqual([
			["a", "float", "number"],
			["b", "float", "number"],
			["c", "double", "number"],
			["d", "double", "number"],
		]);
	});

	it("exports every row with its column names", async () => {
		await expect(adapter.exportTableData({ db: "main", tableName: "users" })).resolves.toEqual(
			{
				cols: ["id", "name"],
				rows: [
					{ id: 1, name: "Ada" },
					{ id: 2, name: "Linus" },
				],
			},
		);
	});

	it("exports a table with no rows as its column names", async () => {
		await exec("CREATE TABLE empty_export (id INTEGER PRIMARY KEY, label TEXT)");

		await expect(
			adapter.exportTableData({ db: "main", tableName: "empty_export" }),
		).resolves.toEqual({ cols: ["id", "label"], rows: [] });
	});

	it("answers 404 when exporting a table that does not exist", async () => {
		await expect(
			adapter.exportTableData({ db: "main", tableName: "no_such_export" }),
		).rejects.toMatchObject({ status: 404 });
	});

	it("reports a referenced table instead of dropping it", async () => {
		const result = await adapter.deleteTable({
			db: "main",
			tableName: "users",
			cascade: false,
		});

		expect(result).toMatchObject({ deletedCount: 0, fkViolation: true });
		expect(result.relatedRecords).toEqual([
			expect.objectContaining({ tableName: "orders", records: [{ id: 10, user_id: 1 }] }),
		]);
		expect((await adapter.getTablesList("main")).map((t) => t.tableName)).toContain("users");
	});

	it("reports a referenced row instead of failing the delete", async () => {
		const result = await adapter.deleteRecords({
			db: "main",
			tableName: "users",
			primaryKeys: [{ columnName: "id", value: 1 }],
		});

		expect(result).toMatchObject({ deletedCount: 0, fkViolation: true });
		expect(result.relatedRecords[0]?.records).toEqual([{ id: 10, user_id: 1 }]);
	});

	it("marks primary and foreign key columns", async () => {
		const cols = await adapter.getTableColumns({ db: "main", tableName: "orders" });

		expect(cols.find((c) => c.columnName === "id")).toMatchObject({
			isPrimaryKey: true,
			isForeignKey: false,
		});
		expect(cols.find((c) => c.columnName === "user_id")).toMatchObject({
			isPrimaryKey: false,
			isForeignKey: true,
			referencedTable: "users",
			referencedColumn: "id",
		});
	});

	it("names the parent's primary key as the target of a key that names no column", async () => {
		await exec(
			"CREATE TABLE regions (code TEXT, zone INTEGER, PRIMARY KEY (code, zone))",
			"CREATE TABLE shops (id INTEGER PRIMARY KEY, owner INTEGER REFERENCES users, region TEXT, zone INTEGER, FOREIGN KEY (region, zone) REFERENCES regions)",
		);

		const cols = await adapter.getTableColumns({ db: "main", tableName: "shops" });

		expect(
			cols
				.filter((c) => c.isForeignKey)
				.map((c) => [c.columnName, c.referencedTable, c.referencedColumn]),
		).toEqual([
			["owner", "users", "id"],
			["region", "regions", "code"],
			["zone", "regions", "zone"],
		]);
	});

	it("renames a table whose name contains a double quote", async () => {
		await exec(`CREATE TABLE "we""ird" (id INTEGER PRIMARY KEY)`);

		await adapter.renameTable({ db: "main", tableName: 'we"ird', newTableName: 'still"odd' });

		const names = (await adapter.getTablesList("main")).map((t) => t.tableName);
		expect(names).toContain('still"odd');
		expect(names).not.toContain('we"ird');
	});

	it("keeps the table's other rules when a column is edited", async () => {
		await exec(
			"CREATE TABLE records (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, quantity INT CHECK(quantity >= 0), label TEXT NOT NULL, doubled INT GENERATED ALWAYS AS (quantity * 2) STORED)",
			"INSERT INTO records (email, quantity, label) VALUES ('a@x.io', 2, 'one'), ('b@x.io', 3, 'two'), ('z@x.io', 9, 'gone')",
			"DELETE FROM records WHERE id = 3",
		);

		await adapter.alterColumn({
			db: "main",
			tableName: "records",
			columnName: "label",
			columnType: "TEXT",
			isNullable: true,
		});

		await expect(
			exec("INSERT INTO records (email, quantity, label) VALUES ('a@x.io', 1, 'dup')"),
		).rejects.toThrow(/UNIQUE/);
		await expect(
			exec("INSERT INTO records (email, quantity, label) VALUES ('c@x.io', -1, 'neg')"),
		).rejects.toThrow(/CHECK/);
		// AUTOINCREMENT never reuses an id, including 3, deleted before the edit.
		await exec(
			"DELETE FROM records WHERE id = 2",
			"INSERT INTO records (email, quantity) VALUES ('d@x.io', 5)",
		);
		expect(
			await select("SELECT id, quantity, doubled, label FROM records ORDER BY id"),
		).toEqual([
			{ id: 1n, quantity: 2n, doubled: 4n, label: "one" },
			{ id: 4n, quantity: 5n, doubled: 10n, label: null },
		]);
	});

	it("changes only the nullability and default of a column with its own rules", async () => {
		await exec(
			"CREATE TABLE stock (id INTEGER PRIMARY KEY, sku TEXT COLLATE NOCASE UNIQUE NOT NULL DEFAULT 'x', qty INT)",
			"INSERT INTO stock VALUES (1, 'ABC', 1)",
		);

		await adapter.alterColumn({
			db: "main",
			tableName: "stock",
			columnName: "sku",
			columnType: "TEXT",
			isNullable: true,
			defaultValue: "'none'",
		});

		await expect(exec("INSERT INTO stock (id, sku) VALUES (2, 'abc')")).rejects.toThrow(
			/UNIQUE/,
		);
		await exec(
			"INSERT INTO stock (id, sku) VALUES (3, NULL)",
			"INSERT INTO stock (id, qty) VALUES (4, 1)",
		);
		expect(await select("SELECT id, sku FROM stock ORDER BY id")).toEqual([
			{ id: 1n, sku: "ABC" },
			{ id: 3n, sku: null },
			{ id: 4n, sku: "none" },
		]);
	});

	it("edits a column of a table whose definition has a comment holding a parenthesis", async () => {
		await exec(
			"CREATE TABLE notes (id INTEGER PRIMARY KEY, x TEXT CHECK (length(x) > 0 /* ) */), -- )\n y TEXT)",
		);

		await adapter.alterColumn({
			db: "main",
			tableName: "notes",
			columnName: "y",
			columnType: "TEXT",
			isNullable: false,
			defaultValue: "'none'",
		});

		await expect(exec("INSERT INTO notes (id, x) VALUES (1, '')")).rejects.toThrow(/CHECK/);
		await exec("INSERT INTO notes (id, x) VALUES (2, 'ok')");
		expect(await select("SELECT id, x, y FROM notes")).toEqual([
			{ id: 2n, x: "ok", y: "none" },
		]);
	});
});
