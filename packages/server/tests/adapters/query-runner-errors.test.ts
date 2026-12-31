/**
 * A mistake in the SQL a user types into the query runner (a typo, a table or column that does
 * not exist) is theirs to fix, so every engine answers 400 with the database's message (it reached
 * Sentry as a server failure: DB-STUDIO-SERVER-13). Ways this can go wrong:
 * - an engine answers 500, or 404 for a missing table, for a mistake in the user's SQL
 * - the 400 swallows a permission refusal, which must still answer 403
 * - a failure that is not the user's SQL (e.g. a cancelled statement) turns into a 400
 * - on SQLite, only some mistakes answer 400, and a query of only a comment answers 500
 *   "not an error" (DB-STUDIO-SERVER-1R, -1E)
 * - on ClickHouse, a write to a read-only server or a value the column cannot hold answers 500
 */
import { parseError } from "@clickhouse/client";
import mssql from "mssql";
import { DatabaseError } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ADAPTERS } from "@/adapters/adapter.registry.js";
import { NO_STATEMENT_MESSAGE, READ_ONLY_MESSAGE } from "@/adapters/base.adapter.js";
import { loadDriver } from "@/drivers.js";
import { closeConnection, createConnection, registerConnection } from "@/open-connections.js";
import { openEngine } from "../engine.js";

// Every stubbed connection fails its statement with the error the case sets.
let failure = new Error("unset");

const fail = async () => {
	throw failure;
};

const answer = async (
	engine: "pg" | "mysql" | "mssql" | "oracle" | "clickhouse" | "sqlite",
	query: string,
) => {
	const adapter = ADAPTERS[engine];

	try {
		await adapter.executeQuery({ query, db: "appdb" });
	} catch (e) {
		return adapter.classifyError(e);
	}

	throw new Error(`${engine} ran the query`);
};

const pgError = (code: string, message: string) => {
	const error = new DatabaseError(message, 0, "error");
	error.code = code;

	return error;
};

const mysqlError = (errno: number, sqlState: string, message: string) =>
	Object.assign(new Error(message), { errno, sqlState });

const mssqlError = (number: number, message: string) =>
	Object.assign(new mssql.RequestError(message, "EREQUEST"), { number });

// The real adapters run; only the connection each one is handed is stubbed.
const handing = <C>(conn: C) => ({
	connect: <T>(_db: string, work: (conn: C) => Promise<T>) => work(conn),
});

beforeAll(async () => {
	await Promise.all([loadDriver("pg"), loadDriver("oracle")]);
	Object.assign(ADAPTERS.pg, handing({ query: fail }));
	Object.assign(ADAPTERS.mysql, handing({ execute: fail }));
	Object.assign(ADAPTERS.mssql, handing({ request: () => ({ query: fail }) }));
	Object.assign(ADAPTERS.oracle, handing({ execute: fail }));
});

const clickhouse = createConnection("clickhouse://app@localhost:1/appdb");

// The SQLite case opens a connection of its own, so the ClickHouse one is made current per case.
beforeEach(() => {
	if (clickhouse.dbType !== "clickhouse") throw new Error("Expected a ClickHouse connection");

	registerConnection("query-runner-errors", {
		...clickhouse,
		// SAFETY: the query runner calls only query() and command() on a client, which the fake has.
		connector: {
			...clickhouse.connector,
			client: async () => ({ query: fail, command: fail }) as never,
		},
	});
});

afterAll(() => closeConnection("query-runner-errors"));

describe("query runner with a mistake in the user's SQL", () => {
	it.each([
		["pg", pgError("42P01", 'relation "missing" does not exist')],
		["pg", pgError("42601", 'syntax error at or near "SELEC"')],
		["pg", pgError("42703", 'column "nme" does not exist')],
		[
			"mysql",
			mysqlError(
				1064,
				"42000",
				"You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'SELEC 1' at line 1",
			),
		],
		["mysql", mysqlError(1146, "42S02", "Table 'appdb.missing' doesn't exist")],
		["mysql", mysqlError(1054, "42S22", "Unknown column 'nme' in 'field list'")],
		["mssql", mssqlError(2812, "Could not find stored procedure 'SELEC'.")],
		["mssql", mssqlError(208, "Invalid object name 'missing'.")],
		["mssql", mssqlError(207, "Invalid column name 'nme'.")],
		["oracle", new Error("ORA-00900: invalid SQL statement")],
		["oracle", new Error('ORA-00942: table or view "APP"."MISSING" does not exist')],
		["oracle", new Error('ORA-00904: "NME": invalid identifier')],
		[
			"clickhouse",
			parseError(
				"Code: 62. DB::Exception: Syntax error: failed at position 1 ('SELEC'): SELEC 1. Expected one of: Query, Query with output, EXPLAIN, SELECT query. (SYNTAX_ERROR) (version 25.3.1.1 (official build))",
			),
		],
		[
			"clickhouse",
			parseError(
				"Code: 60. DB::Exception: Unknown table expression identifier 'missing' in scope SELECT * FROM missing. (UNKNOWN_TABLE) (version 25.3.1.1 (official build))",
			),
		],
		[
			"clickhouse",
			parseError(
				"Code: 47. DB::Exception: Unknown expression identifier `nme` in scope SELECT nme FROM users. (UNKNOWN_IDENTIFIER) (version 25.3.1.1 (official build))",
			),
		],
	] as const)("%s answers 400 with the database's message", async (engine, error) => {
		failure = error;

		const { status, message } = await answer(engine, "SELECT nme FROM missing");

		expect(status).toBe(400);
		expect(message).toBe(error.message);
	});

	it("SQLite answers 400 with the database's message", async () => {
		const sqlite = await openEngine("sqlite");

		try {
			const typo = await answer("sqlite", "SELEC 1");
			const missing = await answer("sqlite", "SELECT * FROM missing");

			expect([typo.status, missing.status]).toEqual([400, 400]);
			expect(typo.message).toContain('near "SELEC": syntax error');
			expect(missing.message).toContain("no such table: missing");
		} finally {
			await sqlite.close();
		}
	});

	it("SQLite answers 400 for every mistake it finds in the statement", async () => {
		const sqlite = await openEngine("sqlite");
		await sqlite.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)");

		try {
			for (const [query, message] of [
				["SELECT count(1, 2, 3)", "wrong number of arguments"],
				[
					"SELECT id FROM users UNION SELECT id, name FROM users",
					"same number of result columns",
				],
				["INSERT INTO users VALUES (1)", "2 columns but 1 values"],
				["SELECT * FROM users ORDER BY 9", "out of range"],
				["CREATE TABLE users (id)", "already exists"],
				["-- nothing here", NO_STATEMENT_MESSAGE],
			] as const) {
				const error = await answer("sqlite", query);

				expect([query, error.status]).toEqual([query, 400]);
				expect(error.message).toContain(message);
			}
		} finally {
			await sqlite.close();
		}
	});
});

describe("query runner with a failure outside the user's SQL", () => {
	it.each([
		["pg", 403, pgError("42501", "permission denied for table secrets")],
		[
			"mysql",
			403,
			mysqlError(1142, "42000", "SELECT command denied to user 'app'@'%' for table 'secrets'"),
		],
		[
			"mssql",
			403,
			mssqlError(
				229,
				"The SELECT permission was denied on the object 'secrets', database 'appdb', schema 'dbo'.",
			),
		],
		["pg", 500, pgError("57014", "canceling statement due to statement timeout")],
		["oracle", 500, new Error("ORA-01013: user requested cancel of current operation")],
	] as const)("%s still answers %i for: %s", async (engine, status, error) => {
		failure = error;

		expect((await answer(engine, "SELECT * FROM secrets")).status).toBe(status);
	});
});

describe("ClickHouse writes the server refuses", () => {
	it("answers 403 with the read-only message for a write to a read-only server", async () => {
		failure = parseError(
			"Code: 164. DB::Exception: app: Cannot execute query in readonly mode. (READONLY) (version 25.3.1.1 (official build))",
		);

		const { status, message } = await answer("clickhouse", "INSERT INTO users VALUES (1)");

		expect([status, message]).toEqual([403, READ_ONLY_MESSAGE]);
	});

	it("answers 400 for a value the column cannot hold", async () => {
		failure = parseError(
			"Code: 6. DB::Exception: Cannot parse string 'abc' as Int32: syntax error at begin of string. (CANNOT_PARSE_TEXT) (version 25.3.1.1 (official build))",
		);

		expect((await answer("clickhouse", "INSERT INTO users VALUES ('abc')")).status).toBe(400);
	});
});
