/**
 * A page cursor is one the server made for the same read. Any other is answered 400 on every
 * SQL engine, as Redis answers it, so the client can go back to the first page. Ways this can go
 * wrong:
 * - a cursor that does not decode serves the first page, reported as a later one
 * - a keyset cursor made for another sort serves rows after a boundary it does not hold
 * - an OFFSET cursor holding a negative, fractional or non-numeric offset reaches the SQL, which
 *   fails with a 500 (MSSQL, Oracle and ClickHouse write OFFSET into the statement)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encodeCursor } from "@/adapters/cursor.js";
import { offsetOf } from "@/adapters/sql-pagination.js";
import { openSqliteApp } from "../sqlite-app.js";

let sqlite: Awaited<ReturnType<typeof openSqliteApp>>;

beforeAll(async () => {
	sqlite = await openSqliteApp();
});

afterAll(() => sqlite.close());

const page = async (query: string) => {
	const response = await sqlite.request(`/sqlite/tables/users/data?db=main&limit=1&${query}`);

	return { status: response.status, body: await response.json() };
};

describe("SQL page cursors", () => {
	it("pages with the cursor a page gave", async () => {
		const first = await page("");
		const second = await page(`cursor=${first.body.data.meta.nextCursor}`);

		expect(second.status).toBe(200);
		expect(second.body.data.data.map((row: { name: string }) => row.name)).toEqual(["Ada"]);
	});

	it.each([
		["that does not decode", "not-a-cursor"],
		["of another shape", encodeCursor({ page: 2 })],
		["made for another sort", encodeCursor({ values: { name: "Ada" } })],
	])("answers 400 for a cursor %s", async (_label, cursor) => {
		const { status } = await page(`cursor=${cursor}`);

		expect(status).toBe(400);
	});

	it.each([
		["negative", -10],
		["fractional", 1.5],
		["textual", "10; SELECT 1"],
		["too large", Number.MAX_SAFE_INTEGER * 2],
	])("refuses a %s offset", (_label, offset) => {
		expect(() => offsetOf(encodeCursor({ values: { _offset: offset } }))).toThrow(
			expect.objectContaining({ status: 400 }),
		);
	});

	it("reads the offset an OFFSET page wrote", () => {
		expect(offsetOf(encodeCursor({ values: { _offset: 50 } }))).toBe(50);
		expect(offsetOf(undefined)).toBe(0);
	});
});
