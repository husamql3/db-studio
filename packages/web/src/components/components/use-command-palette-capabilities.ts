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

	return {
		section,
		openTable,
		hasSection: (id: SectionId) => hasSection(engine, id),
		canCreateTable: !schemaLock,
		canEditRecords: Boolean(openTable) && !readOnly,
		recordsHint: readOnly ? READ_ONLY_REASON : NO_TABLE_HINT,
		canEditSchema: Boolean(openTable) && !schemaLock,
		schemaHint: schemaLock ?? NO_TABLE_HINT,
	};
};
