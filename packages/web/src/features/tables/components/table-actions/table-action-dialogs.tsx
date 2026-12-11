import type { RelatedRecord } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@db-studio/ui/dialog";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { create } from "zustand";
import { RelatedRecordsView } from "@/features/tables/components/header/force-delete-dialog";
import { useDeleteTable } from "@/features/tables/hooks/use-delete-table";
import { useRenameTable } from "@/features/tables/hooks/use-rename-table";
import { tableLink, tableViewOf, useOpenTable, useSection } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";

export type TableRef = { tableName: string; schemaName?: string };

/** The table the dialogs act on; the palette and every sidebar row share one set of dialogs. */
const useDialogTable = create<{ table: TableRef | null; relatedRecords: RelatedRecord[] }>()(
	() => ({ table: null, relatedRecords: [] }),
);

export const openTableDialog = (dialog: "rename" | "delete", table: TableRef) => {
	useDialogTable.setState({ table, relatedRecords: [] });
	useOverlayStore.getState().openOverlay(`tables.${dialog}-table`);
};

const close = (
	id: "tables.rename-table" | "tables.delete-table" | "tables.force-delete-table",
) => useOverlayStore.getState().closeOverlay(id);

const useIsOpenTable = ({ tableName, schemaName }: TableRef) => {
	const open = useOpenTable();

	return open?.tableName === tableName && open.schemaName === schemaName;
};

/** Rename, delete and force-delete, for whichever table a menu or the palette names. */
export const TableActionDialogs = () => {
	const { table, relatedRecords } = useDialogTable();
	const { isOverlayOpen } = useOverlayStore();

	if (!table) return null;

	return (
		<>
			<Dialog
				open={isOverlayOpen("tables.rename-table")}
				onOpenChange={(open) => {
					if (!open) close("tables.rename-table");
				}}
			>
				<DialogContent className="max-w-md">
					<RenameTableForm table={table} />
				</DialogContent>
			</Dialog>

			<Dialog
				open={isOverlayOpen("tables.delete-table")}
				onOpenChange={(open) => {
					if (!open) close("tables.delete-table");
				}}
			>
				<DialogContent className="max-w-md">
					<DeleteTableConfirm table={table} />
				</DialogContent>
			</Dialog>

			<Dialog
				open={isOverlayOpen("tables.force-delete-table")}
				onOpenChange={(open) => {
					if (!open) close("tables.force-delete-table");
				}}
			>
				<DialogContent className="max-w-xl! max-h-[calc(100vh-1rem)]!">
					<ForceDeleteTableConfirm
						table={table}
						relatedRecords={relatedRecords}
					/>
				</DialogContent>
			</Dialog>
		</>
	);
};

const RenameTableForm = ({ table }: { table: TableRef }) => {
	const id = useId();
	const navigate = useNavigate();
	const view = tableViewOf(useSection());
	const isOpenTable = useIsOpenTable(table);
	const { renameTable, isRenamingTable } = useRenameTable(table);
	const [newTableName, setNewTableName] = useState(table.tableName);
	const trimmed = newTableName.trim();
	const canRename = Boolean(trimmed) && trimmed !== table.tableName && !isRenamingTable;

	const rename = async () => {
		try {
			await renameTable({ newTableName: trimmed });
			close("tables.rename-table");

			if (isOpenTable) navigate(tableLink({ ...table, tableName: trimmed }, view));
		} catch {
			// useRenameTable's toast reports the failure.
		}
	};

	return (
		<form
			className="space-y-4"
			onSubmit={(e) => {
				e.preventDefault();

				if (canRename) void rename();
			}}
		>
			<DialogHeader>
				<DialogTitle>Rename Table</DialogTitle>
				<DialogDescription>
					Update the table name while keeping all data and schema unchanged.
				</DialogDescription>
			</DialogHeader>

			<div className="space-y-2">
				<Label htmlFor={`${id}-current`}>Current name</Label>
				<Input
					id={`${id}-current`}
					value={table.tableName}
					readOnly
					disabled
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor={`${id}-new`}>New name</Label>
				<Input
					id={`${id}-new`}
					value={newTableName}
					onChange={(e) => setNewTableName(e.target.value)}
					placeholder="table_name"
					autoFocus
					disabled={isRenamingTable}
				/>
			</div>

			<DialogFooter className="gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={() => close("tables.rename-table")}
					disabled={isRenamingTable}
				>
					Cancel
				</Button>
				<Button
					type="submit"
					disabled={!canRename}
				>
					{isRenamingTable ? "Renaming..." : "Rename Table"}
				</Button>
			</DialogFooter>
		</form>
	);
};

const DeleteTableConfirm = ({ table }: { table: TableRef }) => {
	const navigate = useNavigate();
	const isOpenTable = useIsOpenTable(table);
	const { deleteTable, isDeletingTable } = useDeleteTable();

	const handleDelete = async () => {
		try {
			const result = await deleteTable(table.tableName, table.schemaName);
			close("tables.delete-table");

			if (result.fkViolation) {
				useDialogTable.setState({ relatedRecords: result.relatedRecords });
				useOverlayStore.getState().openOverlay("tables.force-delete-table");
			} else if (isOpenTable) {
				navigate({ to: "/" });
			}
		} catch {
			// useDeleteTable's toast reports the failure.
		}
	};

	return (
		<>
			<DialogHeader>
				<DialogTitle>Delete Table</DialogTitle>
				<DialogDescription>
					Are you sure you want to delete the table{" "}
					<span className="font-semibold text-foreground">"{table.tableName}"</span>? This
					action cannot be undone and all data will be permanently lost.
				</DialogDescription>
			</DialogHeader>
			<DialogFooter className="gap-2">
				<Button
					variant="outline"
					onClick={() => close("tables.delete-table")}
					disabled={isDeletingTable}
				>
					Cancel
				</Button>
				<Button
					variant="destructive"
					onClick={handleDelete}
					disabled={isDeletingTable}
				>
					{isDeletingTable ? "Deleting..." : "Delete Table"}
				</Button>
			</DialogFooter>
		</>
	);
};

const ForceDeleteTableConfirm = ({
	table,
	relatedRecords,
}: {
	table: TableRef;
	relatedRecords: RelatedRecord[];
}) => {
	const navigate = useNavigate();
	const isOpenTable = useIsOpenTable(table);
	const { forceDeleteTable, isDeletingTable } = useDeleteTable();

	const handleForceDelete = async () => {
		try {
			await forceDeleteTable(table.tableName, table.schemaName);
			close("tables.force-delete-table");

			if (isOpenTable) navigate({ to: "/" });
		} catch {
			// useDeleteTable's toast reports the failure.
		}
	};

	return (
		<>
			<DialogHeader>
				<DialogTitle>Cannot Delete - Foreign Key Constraint</DialogTitle>
				<DialogDescription>
					The table <span className="font-semibold text-foreground">"{table.tableName}"</span>{" "}
					cannot be deleted because it is referenced by records in other tables. You can either
					cancel the operation or force delete, which will also delete all related records.
				</DialogDescription>
			</DialogHeader>

			<RelatedRecordsView relatedRecords={relatedRecords} />

			<DialogFooter className="gap-2">
				<Button
					variant="outline"
					onClick={() => close("tables.force-delete-table")}
					disabled={isDeletingTable}
				>
					Cancel
				</Button>
				<Button
					variant="destructive"
					onClick={handleForceDelete}
					disabled={isDeletingTable}
				>
					{isDeletingTable ? "Deleting..." : "Force Delete All"}
				</Button>
			</DialogFooter>
		</>
	);
};
