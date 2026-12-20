import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { buildSchemaGraph } from "@/features/visualizer/utils/schema-graph";
import { useSchemaChoice } from "@/hooks/use-schema-choice";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";
import type { SchemaGraphTable } from "@/shared/api";
import { CONSTANTS } from "@/utils/constants";

const NO_TABLES: SchemaGraphTable[] = [];

/** The database's tables and foreign keys, narrowed to the schema the toolbar picks. */
export const useSchemaGraph = () => {
	const [selected, setSchema] = useQueryState("schema", {
		defaultValue: CONSTANTS.ALL_SCHEMAS,
	});

	const { tables = NO_TABLES, isLoading, error } = useTablesWithColumns();
	const { schemas, showDropdown, schema } = useSchemaChoice(tables, selected);

	const graph = useMemo(
		() =>
			buildSchemaGraph(
				schema === CONSTANTS.ALL_SCHEMAS
					? tables
					: tables.filter((table) => table.schemaName === schema),
			),
		[tables, schema],
	);

	return {
		...graph,
		/** The schema filter, for a database whose tables span several schemas. */
		schemaFilter: showDropdown ? { schemas, schema, setSchema } : undefined,
		isLoading,
		error,
	};
};
