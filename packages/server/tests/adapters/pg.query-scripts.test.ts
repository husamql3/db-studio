/**
 * PostgreSQL runs every statement of a script typed into the query runner, and node-postgres then
 * answers one result per statement. Ways this can go wrong:
 * - the runner answers 500 after the script has already run, so the user retries a script whose
 *   writes are committed
 * - the runner shows a result other than the last statement's, as psql does
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PgAdapter } from "@/adapters/pg/pg.adapter.js";
import { loadDriver } from "@/drivers.js";

// What node-postgres answers for "CREATE TABLE t …; INSERT INTO t …; SELECT x FROM t" (checked
// against PostgreSQL 16).
const scriptResults = [
	{ command: "CREATE", rowCount: null, fields: [], rows: [] },
	{ command: "INSERT", rowCount: 2, fields: [], rows: [] },
	{ command: "SELECT", rowCount: 2, fields: [{ name: "x" }], rows: [{ x: 1 }, { x: 2 }] },
];

type DriverAnswer = typeof scriptResults;

const runnerAnswering = (results: DriverAnswer) =>
	Object.assign(new PgAdapter(), {
		connect: <T>(
			_db: string,
			work: (conn: { query: () => Promise<DriverAnswer> }) => Promise<T>,
		) => work({ query: async () => results }),
	});

beforeAll(() => loadDriver("pg"));

describe("PostgreSQL query runner with a script", () => {
	it("answers the last statement's rows", async () => {
		const answer = await runnerAnswering(scriptResults).executeQuery({
			query: "CREATE TABLE t (x int); INSERT INTO t VALUES (1), (2); SELECT x FROM t",
			db: "appdb",
		});

		expect(answer).toMatchObject({ columns: ["x"], rows: [{ x: 1 }, { x: 2 }], rowCount: 2 });
	});

	it("answers the rows the last statement affected", async () => {
		const answer = await runnerAnswering(scriptResults.slice(0, 2)).executeQuery({
			query: "CREATE TABLE t (x int); INSERT INTO t VALUES (1), (2)",
			db: "appdb",
		});

		expect(answer).toMatchObject({ columns: [], rows: [], rowCount: 2 });
	});
});
