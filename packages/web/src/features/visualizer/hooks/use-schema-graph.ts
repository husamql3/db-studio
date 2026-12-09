import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { buildSchemaGraph } from "@/features/visualizer/lib/schema-graph";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";
import { CONSTANTS } from "@/utils/constants";

export const useSchemaGraph = () => {
	const [schema] = useQueryState(CONSTANTS.ACTIVE_SCHEMA, {
		defaultValue: CONSTANTS.ALL_SCHEMAS,
	});

	const { tables, isLoading, error } = useTablesWithColumns();
	const graph = useMemo(() => buildSchemaGraph(tables ?? [], schema), [tables, schema]);

	return { ...graph, isLoading, error };
};
