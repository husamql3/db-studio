import { READ_ONLY_REASON, useIsReadOnlyConnection } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { hasSection, type SectionId, useOpenTable, useSection } from "@/lib/sections";

export const NO_TABLE_HINT = "Select a table first";
const FIXED_SCHEMA_HINT = "Not available: this database's tables have a fixed schema";

/**
 * Which commands the current route and database can actually run, plus the
 * hint shown on the ones that cannot. Separated from the palette so the
 * gating rules change independently of the command list's presentation.
 */
export const useCommandPaletteCapabilities = () => {
	const section = useSection();
	const openTable = useOpenTable();
	const engine = useDatabaseEngine();
	const readOnly = useIsReadOnlyConnection();
	const canMutateSchema = engine?.schemaMutation !== false && !readOnly;

	// Record and schema sheets mount per-screen (table-screen.tsx,
	// schema-screen.tsx), so those commands only run on their own screen.
	const onTableScreen = Boolean(openTable) && section?.id === "table";
	const onSchemaScreen = Boolean(openTable) && section?.id === "schema";

	return {
		section,
		openTable,
		hasSection: (id: SectionId) => hasSection(engine, id),
		canCreateTable: canMutateSchema,
		canEditRecords: onTableScreen && !readOnly,
		recordsHint: readOnly
			? READ_ONLY_REASON
			: !openTable
				? NO_TABLE_HINT
				: "Open the table data screen first",
		canEditSchema: onSchemaScreen && canMutateSchema,
		schemaHint: readOnly
			? READ_ONLY_REASON
			: !canMutateSchema
				? FIXED_SCHEMA_HINT
				: !openTable
					? NO_TABLE_HINT
					: "Open the table schema screen first",
	};
};
