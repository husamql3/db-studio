/**
 * The schema visualizer and the AI assistant read every table's columns. Failure modes:
 *
 * 1. Every column read starts at once. A schema with more tables than the connection pool has
 *    clients queues them all on the pool, the last ones wait past its acquire timeout
 *    (POOL_ACQUIRE_TIMEOUT), and the whole request fails; the grid's own queries starve meanwhile.
 * 2. Reads that finish out of order pair a table with another table's columns, or reorder the
 *    tables.
 */
import type { ColumnInfoSchemaType, TableInfoSchemaType } from "@db-studio/shared/types";
import { expect, it } from "vitest";
import { tablesWithColumns } from "@/routes/tables-with-columns.js";

it("reads at most 5 tables' columns at a time, keeping each table with its own columns", async () => {
	const tables: TableInfoSchemaType[] = Array.from({ length: 40 }, (_, i) => ({
		tableName: `t${i}`,
		schemaName: "public",
		rowCount: 0,
	}));

	let inFlight = 0;
	let mostInFlight = 0;

	const adapter = {
		getTablesList: async () => tables,
		getTableColumns: async ({ tableName }: { tableName: string }) => {
			inFlight += 1;
			mostInFlight = Math.max(mostInFlight, inFlight);
			// Later tables answer sooner, so completion order differs from table order.
			await new Promise((resolve) => setTimeout(resolve, 40 - Number(tableName.slice(1))));
			inFlight -= 1;

			const column: ColumnInfoSchemaType = {
				columnName: `${tableName}_id`,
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

			return [column];
		},
	};

	const result = await tablesWithColumns(adapter, "shop");

	expect(mostInFlight).toBeLessThanOrEqual(5);
	expect(result.map((t) => [t.tableName, t.columns[0]?.columnName])).toEqual(
		tables.map((t) => [t.tableName, `${t.tableName}_id`]),
	);
});
