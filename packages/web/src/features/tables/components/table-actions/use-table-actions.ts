import type { FormatType } from "@db-studio/shared/types";
import {
	ClipboardCopy,
	Download,
	FileCode,
	type LucideIcon,
	Pencil,
	Trash2,
	Type,
} from "lucide-react";
import { toast } from "sonner";
import { useSchemaLockReason } from "@/features/connections";
import { useSchemaEditStore } from "@/features/schema";
import { useExportFile } from "@/features/tables/hooks/use-export-file";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { hasSection } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";
import { openTableDialog, type TableRef } from "./table-action-dialogs";
import { useCopyTableSchema } from "./use-copy-table-schema";

export const NO_TABLE_HINT = "Select a table first";

export type TableAction = {
	id: string;
	label: string;
	/** What it does to the table, for the command palette. */
	description: string;
	icon: LucideIcon;
	/** The sidebar menu separates the groups and puts `export` in a submenu. */
	group: "copy" | "change" | "export" | "delete";
	keywords: string[];
	/** Why it cannot run now. */
	disabledReason?: string;
	run: () => void;
};

const EXPORTS: { format: FormatType; label: string }[] = [
	{ format: "csv", label: "CSV" },
	{ format: "json", label: "JSON" },
	{ format: "xlsx", label: "Excel" },
];

/** What can be done to a table, for its sidebar menu and, on the open table, the palette. */
export const useTableActions = (table: TableRef | undefined): TableAction[] => {
	const engine = useDatabaseEngine();
	const schemaLock = useSchemaLockReason();
	const { exportFile, isExportingFile } = useExportFile();
	const { copyTableSchema, isCopyingSchema } = useCopyTableSchema();
	const { setEditingTable } = useSchemaEditStore();
	const { openOverlay } = useOverlayStore();
	const name = table?.tableName;

	const actions: (Omit<TableAction, "run"> & { run: (table: TableRef) => void })[] = [
		{
			id: "copy-name",
			label: "Copy table name",
			description: `Copy ${name} to the clipboard`,
			icon: ClipboardCopy,
			group: "copy",
			keywords: ["copy", "name", "clipboard"],
			run: ({ tableName }) =>
				void toast.promise(navigator.clipboard.writeText(tableName), {
					success: `Copied ${tableName}`,
					error: "Could not copy to the clipboard",
				}),
		},
		...(hasSection(engine, "schema")
			? [
					{
						id: "copy-schema",
						label: "Copy table schema",
						description: `Copy the schema of ${name} to the clipboard`,
						icon: FileCode,
						group: "copy" as const,
						keywords: ["copy", "schema", "ddl", "clipboard"],
						disabledReason: isCopyingSchema ? "Copying the schema..." : undefined,
						run: ({ tableName, schemaName }: TableRef) =>
							void copyTableSchema(tableName, schemaName),
					},
				]
			: []),
		{
			id: "rename",
			label: "Rename table",
			description: `Give ${name} a new name`,
			icon: Type,
			group: "change",
			keywords: ["rename", "name", "table"],
			disabledReason: schemaLock,
			run: (target) => openTableDialog("rename", target),
		},
		{
			id: "edit",
			label: "Edit table",
			description: `Change the columns of ${name}`,
			icon: Pencil,
			group: "change",
			keywords: ["edit", "alter", "columns", "table"],
			disabledReason: schemaLock,
			run: ({ tableName, schemaName }) => {
				setEditingTable({ tableName, schemaName });
				openOverlay("schema.edit-table");
			},
		},
		...EXPORTS.map(({ format, label }) => ({
			id: `export-${format}`,
			label: `Export as ${label}`,
			description: `Download ${name} as a ${label} file`,
			icon: Download,
			group: "export" as const,
			keywords: ["export", "download", format],
			disabledReason: isExportingFile ? "Exporting..." : undefined,
			run: ({ tableName, schemaName }: TableRef) =>
				void exportFile({ tableName, schemaName, format }),
		})),
		{
			id: "delete",
			label: "Delete table",
			description: `Drop ${name} and all its rows`,
			icon: Trash2,
			group: "delete",
			keywords: ["delete", "drop", "remove", "table"],
			disabledReason: schemaLock,
			run: (target) => openTableDialog("delete", target),
		},
	];

	return actions.map(({ run, disabledReason, ...action }) => ({
		...action,
		disabledReason: table ? disabledReason : NO_TABLE_HINT,
		run: () => {
			if (table) run(table);
		},
	}));
};
