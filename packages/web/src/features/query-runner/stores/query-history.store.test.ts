import { beforeEach, describe, expect, it } from "vitest";
import { QUERY_HISTORY_LIMIT, useQueryHistoryStore } from "./query-history.store";

/*
 * Failure modes:
 * - The history grows without bound in localStorage.
 * - The cap drops the newest runs instead of the oldest.
 * - Running the same query again adds a duplicate row instead of moving it to the top.
 * - A re-run keeps the stats of its first run (an old error, an old row count).
 */

const record = (query: string, stats: { rowCount?: number; error?: string } = {}) =>
	useQueryHistoryStore.getState().recordExecution({ query, durationMs: 1, ...stats });

describe("query history", () => {
	beforeEach(() => useQueryHistoryStore.setState({ entries: [] }));

	it(`keeps only the newest ${QUERY_HISTORY_LIMIT} runs, newest first`, () => {
		for (let i = 1; i <= QUERY_HISTORY_LIMIT + 5; i++) record(`SELECT ${i};`);

		const queries = useQueryHistoryStore.getState().entries.map((entry) => entry.query);
		expect(queries).toHaveLength(QUERY_HISTORY_LIMIT);
		expect(queries[0]).toBe(`SELECT ${QUERY_HISTORY_LIMIT + 5};`);
		expect(queries.at(-1)).toBe("SELECT 6;");
	});

	it("moves a re-run query to the top with its latest outcome", () => {
		record("SELECT * FROM missing;", { error: "no such table: missing" });
		record("SELECT 2;", { rowCount: 1 });
		record("SELECT * FROM missing;", { rowCount: 3 });

		const { entries } = useQueryHistoryStore.getState();
		expect(entries.map((entry) => entry.query)).toEqual([
			"SELECT * FROM missing;",
			"SELECT 2;",
		]);
		expect(entries[0].rowCount).toBe(3);
		expect(entries[0].error).toBeUndefined();
	});
});
