/**
 * A grid save on PostgreSQL runs in a transaction; when a write fails, the transaction is rolled
 * back. When the connection is lost, the ROLLBACK fails too. Failure modes:
 * - the ROLLBACK's failure replaces the write's, so a duplicate key answers 503 instead of 409
 *   and the user is told the database is unreachable
 * - the connection is not handed back to the pool after the failed transaction
 */
import { DatabaseError } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PgAdapter } from "@/adapters/pg/pg.adapter.js";
import { loadDriver } from "@/drivers.js";
import { closeConnection, createConnection, registerConnection } from "@/open-connections.js";

const duplicateKey = () => {
	const error = new DatabaseError(
		'duplicate key value violates unique constraint "users_email_key"',
		0,
		"error",
	);

	error.code = "23505";

	return error;
};

// A pg connection whose UPDATE hits a duplicate key and whose ROLLBACK finds the socket gone.
const released: string[] = [];

const client = {
	query: async (sql: string) => {
		if (sql.startsWith("UPDATE")) throw duplicateKey();

		if (sql === "ROLLBACK") throw new Error("Connection terminated unexpectedly");

		if (sql.includes("attname")) return { rows: [{ column_name: "id" }], rowCount: 1 };

		return { rows: [], rowCount: 0 };
	},
	release: () => released.push("client"),
};

const pool = { connect: async () => client, query: client.query };

describe("PostgreSQL transaction whose rollback fails", () => {
	beforeAll(async () => {
		await loadDriver("pg");
		const connection = createConnection("postgresql://user@localhost:1/appdb");

		if (connection.dbType !== "pg") throw new Error("Expected a PostgreSQL connection");

		registerConnection("rollback-test", {
			...connection,
			// SAFETY: the adapter calls only connect() and query() on a pool, which the fake has.
			connector: { ...connection.connector, pool: async () => pool as never },
		});
	});

	afterAll(() => closeConnection("rollback-test"));

	it("answers with the write's failure, and hands the connection back", async () => {
		const adapter = new PgAdapter();

		const failure = await adapter
			.updateRecords({
				db: "appdb",
				params: {
					tableName: "users",
					primaryKey: "id",
					updates: [{ columnName: "email", value: "a@b.c", rowData: { id: 1 } }],
				},
			})
			.then(
				() => undefined,
				(e: unknown) => adapter.classifyError(e),
			);

		expect(failure?.status).toBe(409);
		expect(failure?.message).toContain("duplicate key");
		expect(released).toEqual(["client"]);
	});
});
