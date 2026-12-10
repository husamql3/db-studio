import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { buildSchemaGraph } from "@/features/visualizer/lib/schema-graph";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";
import { CONSTANTS } from "@/utils/constants";

export const useSchemaGraph = () => {
	const [schema] = useQueryState(CONSTANTS.ACTIVE_SCHEMA, {
		defaultValue: CONSTANTS.ALL_SCHEMAS,
	});

	const engine = useDatabaseEngine();
	const { tables, isLoading, error } = useTablesWithColumns();
	const graph = useMemo(() => buildSchemaGraph(tables ?? [], schema), [tables, schema]);

	// Every schema of the database, not just the selected one, so the filter can switch back.
	const schemas = useMemo(
		() =>
			engine?.schemaSelector
				? [...new Set((tables ?? []).flatMap((table) => table.schemaName ?? []))].sort()
				: [],
		[tables, engine],
	);

	return { ...graph, schemas, isLoading, error };
};
