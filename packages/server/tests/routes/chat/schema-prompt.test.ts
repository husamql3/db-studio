/**
 * The schema the AI assistant receives: every table, schema-qualified, with its columns. Ways it
 * went wrong:
 * - a table outside the search path had its columns looked up without its schema, so it got
 *   another schema's columns or none
 * - a table that cannot be introspected was answered with a wrapped error, which lost the
 *   driver's status classification
 */
import type { ColumnInfoSchemaType, TableInfoSchemaType } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { schemaPrompt } from "@/routes/chat/system-prompt-generator.js";

const id: ColumnInfoSchemaType = {
	columnName: "id",
	dataType: "number",
	dataTypeLabel: "int",
	isNullable: false,
	columnDefault: null,
	isPrimaryKey: true,
	isForeignKey: false,
	referencedTable: null,
	referencedColumn: null,
	enumValues: null,
};

// What the driver answers for a table looked up outside its schema.
const missing = new Error('relation "projects" does not exist');

/** An adapter whose tables only have columns when asked for in their own schema. */
const adapterWith = (tables: TableInfoSchemaType[]) => ({
	getTablesList: async () => tables,
	getTableColumns: async ({ schemaName }: { schemaName?: string }) => {
		if (schemaName !== "analytics") throw missing;

		return [id];
	},
});

const promptOf = (tables: TableInfoSchemaType[]) =>
	schemaPrompt({ connection: { dbType: "pg" }, adapter: adapterWith(tables) }, "dbstudio");

describe("schemaPrompt", () => {
	it("lists each table's columns read in that table's own schema", async () => {
		const prompt = await promptOf([
			{ schemaName: "analytics", tableName: "events", rowCount: 5 },
		]);

		expect(prompt).toContain(
			"### analytics.events\nColumns:\n  - id: int NOT NULL [PRIMARY KEY]\n",
		);
	});

	it("fails with the driver's error when a table cannot be introspected", async () => {
		await expect(
			promptOf([{ schemaName: "public", tableName: "projects", rowCount: 2 }]),
		).rejects.toBe(missing);
	});
});
