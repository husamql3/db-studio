/**
 * Failure modes:
 * - an identifier is quoted with the wrong character for the dialect, or a quote inside it
 *   is not doubled, so the statement breaks or names another table
 * - a single quote in a value ends the literal early (injection)
 * - a backslash is not doubled where string literals treat it as an escape (MySQL, ClickHouse)
 * - SQL Server text loses non-ASCII characters without the N prefix
 * - null, "", 0 and false collapse into each other
 * - booleans come out as TRUE/FALSE on an engine that has no boolean literal
 * - a JSON value is written as [object Object]
 * - a duplicate keeps a key the database generates, or a lone primary key that can never be
 *   reused, or drops a composite key part the user must keep
 * - a duplicate turns a NULL into "", which inserts an empty string instead of the default
 */
import { DATABASE_ENGINES } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { column } from "../../../../tests/column";
import { toDuplicateValues, toInsertStatement } from "./row-actions";

const dialect = (engine: "pg" | "mysql" | "mssql" | "oracle") => {
	const { sqlInsert } = DATABASE_ENGINES[engine];

	if (!sqlInsert) throw new Error(`${engine} writes no SQL inserts`);

	return sqlInsert;
};

describe("toInsertStatement", () => {
	it("quotes identifiers per dialect and doubles quotes inside them", () => {
		const row = { 'a"b': 1 };
		expect(
			toInsertStatement({
				tableName: 't"x',
				schemaName: undefined,
				row,
				dialect: dialect("pg"),
			}),
		).toBe('INSERT INTO "t""x" ("a""b") VALUES (1);');
		expect(
			toInsertStatement({
				tableName: "t`x",
				schemaName: undefined,
				row: { "a`b": 1 },
				dialect: dialect("mysql"),
			}),
		).toBe("INSERT INTO `t``x` (`a``b`) VALUES (1);");
		expect(
			toInsertStatement({
				tableName: "t]x",
				schemaName: undefined,
				row: { "a]b": 1 },
				dialect: dialect("mssql"),
			}),
		).toBe("INSERT INTO [t]]x] ([a]]b]) VALUES (1);");
	});

	it("qualifies the table with its schema", () => {
		expect(
			toInsertStatement({
				tableName: "users",
				schemaName: "auth",
				row: { id: 1 },
				dialect: dialect("pg"),
			}),
		).toBe('INSERT INTO "auth"."users" ("id") VALUES (1);');
	});

	it("keeps null, empty string, zero and false apart", () => {
		const row = { a: null, b: "", c: 0, d: false };
		expect(
			toInsertStatement({
				tableName: "t",
				schemaName: undefined,
				row,
				dialect: dialect("pg"),
			}),
		).toBe(`INSERT INTO "t" ("a", "b", "c", "d") VALUES (NULL, '', 0, FALSE);`);
		expect(
			toInsertStatement({
				tableName: "t",
				schemaName: undefined,
				row,
				dialect: dialect("oracle"),
			}),
		).toBe(`INSERT INTO "t" ("a", "b", "c", "d") VALUES (NULL, '', 0, 0);`);
	});

	it("escapes quotes and backslashes in strings", () => {
		const row = { s: "it's C:\\x" };
		expect(
			toInsertStatement({
				tableName: "t",
				schemaName: undefined,
				row,
				dialect: dialect("pg"),
			}),
		).toBe(`INSERT INTO "t" ("s") VALUES ('it''s C:\\x');`);
		expect(
			toInsertStatement({
				tableName: "t",
				schemaName: undefined,
				row,
				dialect: dialect("mysql"),
			}),
		).toBe("INSERT INTO `t` (`s`) VALUES ('it''s C:\\\\x');");
	});

	it("prefixes SQL Server strings with N and writes booleans as bits", () => {
		expect(
			toInsertStatement({
				tableName: "t",
				schemaName: undefined,
				row: { s: "café", b: true },
				dialect: dialect("mssql"),
			}),
		).toBe("INSERT INTO [t] ([s], [b]) VALUES (N'café', 1);");
	});

	it("writes JSON values as JSON text", () => {
		expect(
			toInsertStatement({
				tableName: "t",
				schemaName: undefined,
				row: { j: { a: [1, "x"] } },
				dialect: dialect("pg"),
			}),
		).toBe(`INSERT INTO "t" ("j") VALUES ('{"a":[1,"x"]}');`);
	});
});

describe("toDuplicateValues", () => {
	it("omits a lone primary key and generated defaults", () => {
		const cols = [
			column("code", { isPrimaryKey: true }),
			column("serial_no", { columnDefault: "nextval('s'::regclass)" }),
			column("name"),
		];

		expect(toDuplicateValues({ code: "A1", serial_no: 7, name: "x" }, cols)).toEqual({
			name: "x",
		});
	});

	it("omits identity and auto-increment columns, and keeps a column with a plain default", () => {
		const cols = [
			column("a", { columnDefault: "auto_increment" }),
			column("b", { columnDefault: "AUTOINCREMENT" }),
			column("c", { columnDefault: "generated always as identity" }),
			column("d", { columnDefault: "IDENTITY(1,1)" }),
			column("created", { columnDefault: "now()" }),
			column("status", { columnDefault: "'active'" }),
		];

		expect(
			toDuplicateValues({ a: 1, b: 2, c: 3, d: 4, created: "2026-01-01", status: "x" }, cols),
		).toEqual({ created: "2026-01-01", status: "x" });
	});

	it("keeps every part of a composite key", () => {
		const cols = [column("a", { isPrimaryKey: true }), column("b", { isPrimaryKey: true })];
		expect(toDuplicateValues({ a: 1, b: 2 }, cols)).toEqual({ a: "1", b: "2" });
	});

	it("leaves NULLs out so the column default applies, but keeps false and empty text", () => {
		const cols = [column("n"), column("f"), column("e")];
		expect(toDuplicateValues({ n: null, f: false, e: "" }, cols)).toEqual({
			f: "false",
			e: "",
		});
	});
});
