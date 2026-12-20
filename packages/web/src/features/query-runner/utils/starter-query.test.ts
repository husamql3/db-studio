import { EDITOR_LANGUAGES } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { starterQuery } from "./starter-query";

/*
 * Failure modes:
 * - The starter query uses `LIMIT` on SQL Server or Oracle, which reject it.
 * - A table outside the default schema is named bare and resolves to nothing (or another table).
 * - The table name is quoted with the wrong dialect's quote, or a quote inside the name is not
 *   doubled, so the statement breaks.
 * - The MongoDB starter keeps `your_collection`, or builds invalid JSON from an odd name.
 * - A connection with no tables gets a query on a table that does not exist.
 */

const table = (tableName: string, schemaName?: string) => ({
	tableName,
	schemaName,
	rowCount: 0,
});

describe("starterQuery", () => {
	it("selects the first rows with each dialect's quotes and row limit", () => {
		expect(starterQuery("sqlite", table("customers"))).toBe(
			'SELECT * FROM "customers" LIMIT 50;\n',
		);
		expect(starterQuery("mysql", table("order`items"))).toBe(
			"SELECT * FROM `order``items` LIMIT 50;\n",
		);
		expect(starterQuery("mssql", table("odd]name", "sales"))).toBe(
			"SELECT TOP 50 * FROM [sales].[odd]]name];\n",
		);
		expect(starterQuery("oracle", table("CUSTOMERS"))).toBe(
			'SELECT * FROM "CUSTOMERS" FETCH FIRST 50 ROWS ONLY;\n',
		);
	});

	it("qualifies a table with its schema", () => {
		expect(starterQuery("pg", table("Orders", "billing"))).toBe(
			'SELECT * FROM "billing"."Orders" LIMIT 50;\n',
		);
	});

	it("finds documents in the first MongoDB collection", () => {
		const query = JSON.parse(starterQuery("mongodb", table('weird "name"')));

		expect(query).toEqual({
			collection: 'weird "name"',
			operation: "find",
			filter: {},
			sort: { _id: 1 },
			limit: 50,
		});
	});

	it("keeps the placeholder when there is no table, and on key-value engines", () => {
		expect(starterQuery("pg", undefined)).toBe(EDITOR_LANGUAGES.pgsql.placeholder);
		expect(starterQuery("mongodb", undefined)).toBe(EDITOR_LANGUAGES.json.placeholder);
		expect(starterQuery("redis", table("strings"))).toBe(
			EDITOR_LANGUAGES.plaintext.placeholder,
		);
	});
});
