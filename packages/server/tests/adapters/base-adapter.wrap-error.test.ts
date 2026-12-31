import { beforeAll, describe, expect, it } from "vitest";
import { MongoAdapter } from "@/adapters/mongo/mongo.adapter.js";
import { MsSqlAdapter } from "@/adapters/mssql/mssql.adapter.js";
import { MySqlAdapter } from "@/adapters/mysql/mysql.adapter.js";
import { OracleAdapter } from "@/adapters/oracle/oracle.adapter.js";
import { PgAdapter } from "@/adapters/pg/pg.adapter.js";
import { loadDriver } from "@/drivers.js";
import { HTTPException } from "@/http-exception.js";

describe("BaseAdapter.classifyError()", () => {
	// PgAdapter checks for a PostgreSQL error, which only exists once a connection loaded pg.
	beforeAll(() => loadDriver("pg"));

	it("maps MySQL connection errno values to 503", () => {
		const error = Object.assign(new Error("connect failed"), { errno: 2003 });
		expect(new MySqlAdapter().classifyError(error).status).toBe(503);
	});

	it("maps MSSQL login failures to 503", () => {
		const error = new Error("Login failed for user");
		expect(new MsSqlAdapter().classifyError(error).status).toBe(503);
	});

	// DB-STUDIO-SERVER-1K, -1M: a server that closed the connection answered 500.
	it("maps a connection the MySQL server closed to 503", () => {
		const error = Object.assign(
			new Error("Connection lost: The server closed the connection."),
			{ code: "PROTOCOL_CONNECTION_LOST", fatal: true },
		);

		expect(new MySqlAdapter().classifyError(error).status).toBe(503);
	});

	// DB-STUDIO-SERVER-7: the pool's checkout timeout is an Error with no name or code of its own;
	// its message is the last connect failure's, where there was one.
	it.each([
		"operation timed out for an unknown reason",
		"Failed to connect to db.example.com:1433 in 10000ms",
	])("maps a SQL Server pool timeout to 503: %s", (message) => {
		expect(new MsSqlAdapter().classifyError(new Error(message)).status).toBe(503);
	});

	it("maps MongoDB network errors to 503", () => {
		const error = Object.assign(new Error("server selection failed"), {
			name: "MongoServerSelectionError",
		});

		expect(new MongoAdapter().classifyError(error)).toMatchObject({
			status: 503,
			cause: error,
		});
	});

	it("maps an exhausted PostgreSQL pool to 503", () => {
		// pg-pool's checkout timeout, a plain Error without a code.
		const error = new Error("timeout exceeded when trying to connect");
		expect(new PgAdapter().classifyError(error).status).toBe(503);
	});

	// DB-STUDIO-SERVER-1G: creating a table without CREATE TABLE answered 500 and reached Sentry.
	it("maps an Oracle privilege refusal (ORA-01031) to 403 that says what to ask for", () => {
		const error = new Error(
			"ORA-01031: insufficient privileges\nHelp: https://docs.oracle.com",
		);

		expect(new OracleAdapter().classifyError(error)).toMatchObject({
			status: 403,
			message:
				"This Oracle user lacks the privilege for this; ask your DBA to grant it (ORA-01031: insufficient privileges)",
		});
	});

	it("preserves HTTPException instances and maps generic errors to 500", () => {
		const httpError = new HTTPException(409, { message: "conflict" });
		expect(new PgAdapter().classifyError(httpError)).toBe(httpError);
		expect(new PgAdapter().classifyError(new Error("boom")).status).toBe(500);
	});

	it("maps non-error thrown values to 500", () => {
		expect(new PgAdapter().classifyError("boom").status).toBe(500);
	});
});
