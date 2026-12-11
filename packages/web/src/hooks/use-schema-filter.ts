import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { CONSTANTS } from "@/utils/constants";

/**
 * The sidebar's schema dropdown over the tables list. A schema this database does not offer,
 * left in the URL from another database, reads as all schemas.
 */
export const useSchemaFilter = () => {
	const [selected, setSchema] = useQueryState(CONSTANTS.ACTIVE_SCHEMA, {
		defaultValue: CONSTANTS.ALL_SCHEMAS,
	});

	const engine = useDatabaseEngine();
	const { tablesList = [] } = useTablesList();

	const schemas = useMemo(
		() =>
			[
				...new Set(
					tablesList.flatMap((table) => (table.schemaName ? [table.schemaName] : [])),
				),
			].sort(),
		[tablesList],
	);

	const showDropdown = (engine?.schemaSelector ?? false) && schemas.length > 1;
	const schema = showDropdown && schemas.includes(selected) ? selected : CONSTANTS.ALL_SCHEMAS;

	return { schemas, showDropdown, schema, setSchema };
};
