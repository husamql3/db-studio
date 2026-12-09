import { useQuery } from "@tanstack/react-query";
import { getSchemaGraph } from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

/** Every table of the selected database with its columns, in one request. */
export const useTablesWithColumns = ({ enabled = true }: { enabled?: boolean } = {}) => {
	const { selectedDatabase } = useDatabaseStore();

	const { data, isLoading, error } = useQuery({
		queryKey: tableKeys.graph(selectedDatabase),
		queryFn: () => getSchemaGraph(selectedDatabase),
		select: (res) => res.data.data,
		enabled: enabled && !!selectedDatabase,
	});

	return { tables: data, isLoading, error };
};
