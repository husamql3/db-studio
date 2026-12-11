import {
	READ_ONLY_REASON,
	useIsReadOnlyConnection,
	useSchemaLockReason,
} from "@/features/connections";
import { NO_TABLE_HINT } from "@/features/tables";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { hasSection, type SectionId, useOpenTable, useSection } from "@/lib/sections";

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
	const schemaLock = useSchemaLockReason();

	// Record and schema sheets mount per-screen (table-screen.tsx,
	// schema-screen.tsx), so those commands only run on their own screen.
	const onTableScreen = Boolean(openTable) && section?.id === "table";
	const onSchemaScreen = Boolean(openTable) && section?.id === "schema";

	return {
		section,
		openTable,
		hasSection: (id: SectionId) => hasSection(engine, id),
		canCreateTable: !schemaLock,
		canEditRecords: onTableScreen && !readOnly,
		recordsHint: readOnly
			? READ_ONLY_REASON
			: !openTable
				? NO_TABLE_HINT
				: "Open the table data screen first",
		canEditSchema: onSchemaScreen && !schemaLock,
		schemaHint:
			schemaLock ?? (openTable ? "Open the table schema screen first" : NO_TABLE_HINT),
	};
};
