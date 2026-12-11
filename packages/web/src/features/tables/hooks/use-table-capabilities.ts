import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { READ_ONLY_REASON, useIsReadOnlyConnection } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { rowKeyColumns } from "../utils/row-identity";

const NO_KEY_REASON = "Editing requires a primary key column";

const COMPOSITE_KEY_REASON =
	"Deleting rows from tables with a composite primary key is not supported yet.";

const FIXED_SCHEMA_REASON = "This database's tables have a fixed schema";

/**
 * What can be done to the open table, each as the reason it is refused, undefined when allowed.
 * Rows are edited and deleted by their key columns, so without `tableCols` (still loading) only
 * the engine and the connection decide. The delete endpoint matches one key column per row, so
 * the server refuses a composite key.
 */
export const useTableCapabilities = (tableCols?: ColumnInfoSchemaType[]) => {
	const engine = useDatabaseEngine();
	const readOnly = useIsReadOnlyConnection() ? READ_ONLY_REASON : undefined;
	const keyColumns = tableCols && rowKeyColumns(tableCols);

	const editReason =
		engine?.rowMutationReason ??
		readOnly ??
		(keyColumns?.length === 0 ? NO_KEY_REASON : undefined);

	return {
		editReason,
		deleteReason:
			editReason ?? (keyColumns && keyColumns.length > 1 ? COMPOSITE_KEY_REASON : undefined),
		insertReason: readOnly,
		schemaReason: engine?.schemaMutation === false ? FIXED_SCHEMA_REASON : readOnly,
	};
};
