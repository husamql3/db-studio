/**
 * DB-STUDIO-SERVER-1A: a mistake in the SQL typed into the query runner answered 500 on DuckDB
 * and reached Sentry as a server failure. Ways this can go wrong:
 * - a syntax error, missing table or missing column answers 500
 * - a query with only a comment answers 500, with a message that does not say what is wrong
 * - the fix hides the advice for an ALTER that DuckDB refuses
 * - the fix turns a constraint violation (409) or a failure outside the SQL (500) into a 400
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { openEngine } from "../engine.js";

describe("DuckDB query runner with a failing statement", () => {
	let duckdb: Awaited<ReturnType<typeof openEngine>>;

	const run = async (query: string) => {
		const res = await createServer().app.handle(
			new Request("http://localhost/api/duckdb/query?db=scratch", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ query }),
			}),
		);

		const { error } = await res.json();

		return { status: res.status, error };
	};

	beforeAll(async () => {
		duckdb = await openEngine("duckdb");
		await duckdb.exec(
			"CREATE TABLE items (id INTEGER PRIMARY KEY, name VARCHAR NOT NULL)",
			"CREATE INDEX items_name ON items (name)",
		);
	});

	afterAll(() => duckdb.close());

	it.each([
		["SELEC 1", 'syntax error at or near "SELEC"'],
		["SELECT 1; SELEC 2", 'syntax error at or near "SELEC"'],
		["SELECT * FROM missing", "Table with name missing does not exist"],
		["SELECT nme FROM items", 'Referenced column "nme" not found'],
	])("answers 400 with the database message for %s", async (query, message) => {
		const { status, error } = await run(query);

		expect(status).toBe(400);
		expect(error).toContain(message);
	});

	it.each(["-- only a comment", ";"])("says there is no statement in %s", async (query) => {
		expect(await run(query)).toEqual({
			status: 400,
			error: "The query has no statement to run.",
		});
	});

	it("keeps the advice for an ALTER that DuckDB refuses", async () => {
		const { status, error } = await run("ALTER TABLE items DROP COLUMN name");

		expect(status).toBe(400);
		expect(error).toMatch(/^DuckDB cannot alter/);
	});

	it("still answers 409 for a constraint violation", async () => {
		expect((await run("INSERT INTO items VALUES (1, NULL)")).status).toBe(409);
	});

	it("still answers 500 for a failure outside the user's SQL", async () => {
		expect((await run("SELECT * FROM read_csv('/no-such-dir/x.csv')")).status).toBe(500);
	});
});
