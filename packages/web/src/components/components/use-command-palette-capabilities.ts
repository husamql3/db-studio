import { useReadOnlyReason, useSchemaLockReason } from "@/features/connections";
import { NO_TABLE_HINT, useTableCapabilities } from "@/features/tables";
import { useOpenTable } from "@/lib/sections";

/** A command on the open table is refused with the reason its screen gives, or when none is open. */
export const useCommandPaletteCapabilities = () => {
	const openTable = useOpenTable();
	const { insertReason } = useTableCapabilities();
	const schemaLock = useSchemaLockReason();
	const readOnly = useReadOnlyReason();

	const onOpenTable = (reason: string | undefined) =>
		reason ?? (openTable ? undefined : NO_TABLE_HINT);

	return {
		canCreateTable: !schemaLock,
		addRecordReason: onOpenTable(insertReason),
		addColumnReason: onOpenTable(schemaLock),
		createIndexReason: onOpenTable(readOnly),
	};
};
