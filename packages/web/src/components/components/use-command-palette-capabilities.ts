import { useReadOnlyReason, useSchemaLockReason } from "@/features/connections";
import { NO_TABLE_HINT, useTableCapabilities } from "@/features/tables";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { hasSection, type SectionId, useOpenTable, useSection } from "@/lib/sections";

/**
 * Which commands the current route and database can run. A command on the open table is refused
 * with the reason its screen gives, else when no table is open.
 */
export const useCommandPaletteCapabilities = () => {
	const section = useSection();
	const openTable = useOpenTable();
	const engine = useDatabaseEngine();
	const { insertReason } = useTableCapabilities();
	const schemaLock = useSchemaLockReason();
	const readOnly = useReadOnlyReason();

	const onOpenTable = (reason: string | undefined) =>
		reason ?? (openTable ? undefined : NO_TABLE_HINT);

	return {
		section,
		openTable,
		hasSection: (id: SectionId) => hasSection(engine, id),
		canCreateTable: !schemaLock,
		addRecordReason: onOpenTable(insertReason),
		addColumnReason: onOpenTable(schemaLock),
		createIndexReason: onOpenTable(readOnly),
	};
};
