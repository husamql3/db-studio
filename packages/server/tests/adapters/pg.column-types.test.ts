/**
 * A column's variant (which editor the grid opens) and its label (the type the schema view shows)
 * describe the same column, so they must agree. Ways they drifted apart on PostgreSQL:
 * - an array column reads as an array to the grid but is labelled `text`
 * - an enum column is labelled `enum` but the grid edits it as free text
 * - any other user-defined type (citext, an extension's type) is labelled `enum` though it has no
 *   values to pick from
 */
import { beforeAll, describe, expect, it } from "vitest";
import { ADAPTERS } from "@/adapters/adapter.registry.js";

// information_schema rows as PostgreSQL reports them; only the connection is stubbed.
const catalog = [
	{ columnName: "tags", dataType: "ARRAY", udtName: "_text", enumValues: null },
	{
		columnName: "mood",
		dataType: "USER-DEFINED",
		udtName: "mood",
		enumValues: "{sad,ok,happy}",
	},
	{ columnName: "email", dataType: "USER-DEFINED", udtName: "citext", enumValues: null },
	{ columnName: "flag", dataType: "boolean", udtName: "bool", enumValues: null },
].map((column) => ({ ...column, isNullable: true, isPrimaryKey: false, isForeignKey: false }));

const conn = { query: async () => ({ rows: catalog }) };

beforeAll(() => {
	Object.assign(ADAPTERS.pg, {
		connect: <T>(_db: string, work: (c: typeof conn) => Promise<T>) => work(conn),
	});
});

describe("PostgreSQL column types", () => {
	it("gives each column a variant and a label that agree", async () => {
		const columns = await ADAPTERS.pg.getTableColumns({ tableName: "moods", db: "appdb" });

		expect(
			columns.map((c) => [c.columnName, c.dataType, c.dataTypeLabel, c.enumValues]),
		).toEqual([
			["tags", "array", "array", null],
			["mood", "enum", "enum", ["sad", "ok", "happy"]],
			["email", "text", "text", null],
			["flag", "boolean", "boolean", null],
		]);
	});
});
