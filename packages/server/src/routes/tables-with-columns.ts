import type { DatabaseSchemaType, TableInfoSchemaType } from "@db-studio/shared/types";
import type { IDbAdapter } from "@/adapters/adapter.interface.js";

/**
 * Column reads in flight at once: half of a 10-client pool. Starting them all at once queues
 * a large schema's reads on the pool past its acquire timeout, and starves the grid meanwhile.
 */
const CONCURRENT_COLUMN_READS = 5;

/** Every table with its columns: the schema visualizer's graph and the AI assistant's schema. */
export const tablesWithColumns = async (
	adapter: Pick<IDbAdapter, "getTablesList" | "getTableColumns">,
	db: DatabaseSchemaType["db"],
) => {
	const tables = await adapter.getTablesList(db);

	const withColumns = async (table: TableInfoSchemaType) => ({
		...table,
		columns: await adapter.getTableColumns({
			tableName: table.tableName,
			schemaName: table.schemaName,
			db,
		}),
	});

	const result: Awaited<ReturnType<typeof withColumns>>[] = [];

	for (let start = 0; start < tables.length; start += CONCURRENT_COLUMN_READS) {
		const batch = tables.slice(start, start + CONCURRENT_COLUMN_READS);
		result.push(...(await Promise.all(batch.map(withColumns))));
	}

	return result;
};
