import { useMemo } from "react";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { CONSTANTS } from "@/utils/constants";

/**
 * The schemas a list spans, and the schema dropdown over it where the engine offers one. A
 * selection the list does not offer reads as all schemas.
 */
export const useSchemaChoice = (list: { schemaName?: string | null }[], selected: string) => {
	const engine = useDatabaseEngine();

	const schemas = useMemo(
		() =>
			[...new Set(list.flatMap((item) => (item.schemaName ? [item.schemaName] : [])))].sort(),
		[list],
	);

	const showDropdown = (engine?.schemaSelector ?? false) && schemas.length > 1;
	const schema = showDropdown && schemas.includes(selected) ? selected : CONSTANTS.ALL_SCHEMAS;
	const showsSchemas = schema === CONSTANTS.ALL_SCHEMAS && schemas.length > 1;

	const schemaPrefix = (schemaName: string | null | undefined) =>
		showsSchemas && schemaName && schemaName !== engine?.defaultSchema
			? `${schemaName}.`
			: undefined;

	const inSchema = (schemaName: string | null | undefined) =>
		schema === CONSTANTS.ALL_SCHEMAS || schemaName === schema;

	return { schemas, showDropdown, schema, schemaPrefix, inSchema };
};
