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
import { getDetailedSchema } from "@/routes/chat/table-details-schema.js";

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

const schemaOf = (tables: TableInfoSchemaType[]) =>
	getDetailedSchema(
		{ connection: { dbType: "pg" }, adapter: adapterWith(tables) },
		"dbstudio",
	);

describe("getDetailedSchema", () => {
	it("reads each table's columns in that table's own schema", async () => {
		expect(
			await schemaOf([{ schemaName: "analytics", tableName: "events", rowCount: 5 }]),
		).toEqual({
			dbType: "pg",
			tables: [
				{
					name: "analytics.events",
					columns: [{ name: "id", type: "int", nullable: false, isPrimaryKey: true }],
				},
			],
		});
	});

	it("fails with the driver's error when a table cannot be introspected", async () => {
		await expect(
			schemaOf([{ schemaName: "public", tableName: "projects", rowCount: 2 }]),
		).rejects.toBe(missing);
	});
});
