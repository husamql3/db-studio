import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import type { SchemaGraphTable } from "@/shared/api";
import { schemaCompletions } from "./schema-completions";

/*
 * Failure modes:
 * - Table names never reach the suggestions, so `FROM cus` offers only keywords.
 * - Tables in several schemas are suggested bare, so two same-named tables are indistinguishable
 *   and the inserted name resolves against the search path instead of the intended schema.
 * - A single-schema database gets `main.` / `public.` prefixes it does not need.
 * - After `customers.`, the columns of every table are offered, or the keywords, instead of
 *   only the columns of `customers`; the match is case-sensitive, so `Customers.` offers nothing.
 * - After `schema.`, the tables of that schema are not offered.
 * - A column shared by several tables (`id`) is suggested once per table outside a dot.
 * - After an alias (`c.`), which names no table or schema, nothing is offered.
 */

const column = (columnName: string, dataTypeLabel = "text") =>
	// SAFETY: completions read only a column's name and type label.
	({ columnName, dataTypeLabel }) as ColumnInfoSchemaType;

const table = (
	tableName: string,
	columns: string[],
	schemaName?: string,
): SchemaGraphTable => ({
	tableName,
	schemaName,
	rowCount: 0,
	columns: columns.map((name) => column(name)),
});

const shop = [
	table("customers", ["id", "email", "full_name"]),
	table("orders", ["id", "customer_id", "total_cents"]),
];

const labels = (text: string, tables = shop) =>
	schemaCompletions(tables, text).items.map((item) => `${item.kind}:${item.label}`);

describe("schemaCompletions", () => {
	it("offers tables and their columns once each outside a dot", () => {
		const { afterDot } = schemaCompletions(shop, "SELECT * FROM cus");

		expect(afterDot).toBe(false);
		expect(labels("SELECT * FROM cus").toSorted()).toEqual([
			"column:customer_id",
			"column:email",
			"column:full_name",
			"column:id",
			"column:total_cents",
			"table:customers",
			"table:orders",
		]);
	});

	it("offers only that table's columns after `table.`, ignoring case", () => {
		expect(schemaCompletions(shop, "SELECT customers.").afterDot).toBe(true);
		expect(labels("SELECT Customers.em")).toEqual([
			"column:id",
			"column:email",
			"column:full_name",
		]);
	});

	it("offers every column once after a qualifier that is no table or schema, such as an alias", () => {
		expect(labels("SELECT c.").toSorted()).toEqual([
			"column:customer_id",
			"column:email",
			"column:full_name",
			"column:id",
			"column:total_cents",
		]);
	});

	it("prefixes tables with their schema only when there are several schemas", () => {
		const tables = [
			table("customers", ["id"], "public"),
			table("customers", ["id", "region"], "archive"),
		];

		expect(labels("FROM ", tables).filter((label) => label.startsWith("table:"))).toEqual([
			"table:public.customers",
			"table:archive.customers",
		]);
		expect(labels("FROM ", [table("customers", ["id"], "main")])).toContain("table:customers");
	});

	it("offers the tables of a schema after `schema.`, and the columns after `schema.table.`", () => {
		const tables = [table("customers", ["id"], "public"), table("events", ["at"], "audit")];

		expect(labels("FROM audit.", tables)).toEqual(["table:events"]);
		expect(labels("SELECT audit.events.", tables)).toEqual(["column:at"]);
	});
});
