import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { READ_ONLY_REASON, useIsReadOnlyConnection } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { getIdentityColumnNames } from "../utils/row-details-utils";

const NO_KEY_REASON = "Editing requires a primary key column";

/**
 * Whether grid edits and deletes can run, and why not: the engine has none, the connection is
 * read-only, or, given the table's columns, no column identifies a row (a primary key, else `id`).
 */
export const useRowMutation = (tableCols?: ColumnInfoSchemaType[]) => {
	const engine = useDatabaseEngine();
	const readOnly = useIsReadOnlyConnection();
	const keyless = tableCols !== undefined && getIdentityColumnNames(tableCols).length === 0;

	const rowMutationReason =
		engine?.rowMutationReason ??
		(readOnly ? READ_ONLY_REASON : keyless ? NO_KEY_REASON : undefined);

	return { canMutateRows: !rowMutationReason, rowMutationReason };
};
