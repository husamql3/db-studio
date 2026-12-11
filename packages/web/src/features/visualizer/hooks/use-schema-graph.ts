import { useMemo } from "react";
import { buildSchemaGraph } from "@/features/visualizer/utils/schema-graph";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";

export const useSchemaGraph = () => {
	const { tables, isLoading, error } = useTablesWithColumns();
	const graph = useMemo(() => buildSchemaGraph(tables ?? []), [tables]);

	return { ...graph, isLoading, error };
};
