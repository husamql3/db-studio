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
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import { useLocation, useNavigate, useParams } from "@tanstack/react-router";
import {
	ClipboardCopy,
	Download,
	EllipsisVertical,
	FileCode,
	Pencil,
	Trash2,
	Type,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { READ_ONLY_REASON, useIsReadOnlyConnection } from "@/features/connections";
import { useSchemaEditStore } from "@/features/schema";
import { useCopyTableSchema } from "@/features/table-builder";
import { useDeleteTable, useExportFile, useRenameTable } from "@/features/tables";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { hasSection, tablePath } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";
import { CONSTANTS } from "@/utils/constants";
import { tableId } from "@/utils/table-id";

export const SidebarListTablesMenu = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName?: string;
}) => {
	const navigate = useNavigate();
	const params = useParams({ strict: false });
	const { pathname } = useLocation();
	const openSchema = useTableSchemaName();
	const { copyTableSchema, isCopyingSchema } = useCopyTableSchema();
	const { exportFile, isExportingFile } = useExportFile();
	const { deleteTable, forceDeleteTable, isDeletingTable } = useDeleteTable();
	const { renameTable, isRenamingTable } = useRenameTable({ tableName, schemaName });
	const { openOverlay, closeOverlay, isOverlayOpen } = useOverlayStore();
	const { setEditingTable } = useSchemaEditStore();
	const engine = useDatabaseEngine();
	const readOnlyReason = useIsReadOnlyConnection() ? READ_ONLY_REASON : undefined;
	const [newTableName, setNewTableName] = useState(tableName);
	const [relatedRecords, setRelatedRecords] = useState<RelatedRecord[]>([]);

	const isOpenTable = params.table === tableName && openSchema === schemaName;

	// Same-named tables in two schemas each get their own dialogs.
	const overlayKey = tableId({ schemaName, tableName });
	const renameOverlayId = `tables.rename-table.${overlayKey}` as const;
	const deleteOverlayId = `tables.delete-table.${overlayKey}` as const;
	const forceDeleteOverlayId = `tables.force-delete-table.${overlayKey}` as const;

	const handleRenameDialogChange = (open: boolean) => {
		if (open) {
			setNewTableName(tableName);
			openOverlay(renameOverlayId);
		} else {
			closeOverlay(renameOverlayId);
		}
	};

	const handleRename = async () => {
		const trimmed = newTableName.trim();

		if (!trimmed || trimmed === tableName) return;

		try {
			await renameTable({ newTableName: trimmed });
			handleRenameDialogChange(false);

			if (isOpenTable) {
				navigate({
					to: tablePath(pathname),
					params: { table: trimmed },
					search: { [CONSTANTS.TABLE_SCHEMA]: schemaName },
				});
			}
		} catch {
			// Error notification handled by toast.promise in useRenameTable
		}
	};

	const handleCopyName = () => {
		navigator.clipboard.writeText(tableName);
		toast.success("Table name copied to clipboard");
	};

	const handleDelete = async () => {
		try {
			const result = await deleteTable(tableName, schemaName);

			if (result.fkViolation) {
				setRelatedRecords(result.relatedRecords);
				closeOverlay(deleteOverlayId);
				openOverlay(forceDeleteOverlayId);
			} else {
				closeOverlay(deleteOverlayId);

				if (isOpenTable) navigate({ to: "/" });
			}
		} catch {
			// Error notification handled by toast.promise in useDeleteTable
		}
	};

	const handleForceDelete = async () => {
		try {
			await forceDeleteTable(tableName, schemaName);
			closeOverlay(forceDeleteOverlayId);

			if (isOpenTable) navigate({ to: "/" });
		} catch {
			// Error notification handled by toast.promise in useDeleteTable
		}
	};

	const handleCancelForceDelete = () => {
		closeOverlay(forceDeleteOverlayId);
		setRelatedRecords([]);
	};

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon-sm"
						onClick={(e) => {
							// Prevent the parent sidebar <Link> from navigating
							// when opening the row actions menu.
							e.stopPropagation();
							e.preventDefault();
						}}
						onPointerDown={(e) => {
							e.stopPropagation();
						}}
					>
						<EllipsisVertical />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					className="w-56"
					align="start"
				>
					<DropdownMenuGroup>
						<DropdownMenuItem onClick={handleCopyName}>
							<ClipboardCopy className="size-4" />
							Copy name
						</DropdownMenuItem>
						{hasSection(engine, "schema") && (
							<DropdownMenuItem
								onClick={() => copyTableSchema(tableName, schemaName)}
								disabled={isCopyingSchema}
							>
								<FileCode className="size-4" />
								Copy table schema
							</DropdownMenuItem>
						)}
						<DropdownMenuSeparator />
						<DropdownMenuItem
							onClick={() => handleRenameDialogChange(true)}
							disabled={Boolean(readOnlyReason)}
							title={readOnlyReason}
						>
							<Type className="size-4" />
							Rename table
						</DropdownMenuItem>
						{engine?.schemaMutation !== false && (
							<DropdownMenuItem
								disabled={Boolean(readOnlyReason)}
								title={readOnlyReason}
								onClick={() => {
									setEditingTable({ tableName, schemaName });
									openOverlay("schema.edit-table");
								}}
							>
								<Pencil className="size-4" />
								Edit table
							</DropdownMenuItem>
						)}
						<DropdownMenuSub>
							<DropdownMenuSubTrigger>
								<Download className="size-4" />
								Export data
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent>
								<DropdownMenuItem
									onClick={() => exportFile({ tableName, schemaName, format: "csv" })}
									disabled={isExportingFile}
								>
									Export as CSV
								</DropdownMenuItem>
								<DropdownMenuItem
									onClick={() => exportFile({ tableName, schemaName, format: "json" })}
									disabled={isExportingFile}
								>
									Export as JSON
								</DropdownMenuItem>
								<DropdownMenuItem
									onClick={() => exportFile({ tableName, schemaName, format: "xlsx" })}
									disabled={isExportingFile}
								>
									Export as Excel
								</DropdownMenuItem>
							</DropdownMenuSubContent>
						</DropdownMenuSub>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							variant="destructive"
							onClick={() => openOverlay(deleteOverlayId)}
							disabled={Boolean(readOnlyReason)}
							title={readOnlyReason}
						>
							<Trash2 className="size-4" />
							Delete table
						</DropdownMenuItem>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>

			<RenameTableDialog
				tableName={tableName}
				newTableName={newTableName}
				setNewTableName={setNewTableName}
				isOpen={isOverlayOpen(renameOverlayId)}
				onOpenChange={handleRenameDialogChange}
				onRename={handleRename}
				isRenaming={isRenamingTable}
			/>

			<DeleteTableDialog
				isOpen={isOverlayOpen(deleteOverlayId)}
				// Controlled and trigger-less: the dialog only ever asks to close.
				onOpenChange={(open) => {
					if (!open) closeOverlay(deleteOverlayId);
				}}
				tableName={tableName}
				onDelete={handleDelete}
				isDeleting={isDeletingTable}
			/>

			<ForceDeleteTableDialog
				isOpen={isOverlayOpen(forceDeleteOverlayId)}
				onOpenChange={(open) => {
					if (!open) closeOverlay(forceDeleteOverlayId);
				}}
				tableName={tableName}
				relatedRecords={relatedRecords}
				onForceDelete={handleForceDelete}
				onCancel={handleCancelForceDelete}
				isDeleting={isDeletingTable}
			/>
		</>
	);
};

const RenameTableDialog = ({
	tableName,
	newTableName,
	setNewTableName,
	isOpen,
	onOpenChange,
	onRename,
	isRenaming,
}: {
	tableName: string;
	newTableName: string;
	setNewTableName: (value: string) => void;
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	onRename: () => void;
	isRenaming: boolean;
}) => {
	const trimmed = newTableName.trim();
	const isDisabled = !trimmed || trimmed === tableName;

	return (
		<Dialog
			open={isOpen}
			onOpenChange={onOpenChange}
		>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Rename Table</DialogTitle>
					<DialogDescription>
						Update the table name while keeping all data and schema unchanged.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="current-table-name">Current name</Label>
						<Input
							id="current-table-name"
							value={tableName}
							readOnly
							disabled
						/>
					</div>

					<div className="space-y-2">
						<Label htmlFor="new-table-name">New name</Label>
						<Input
							id="new-table-name"
							value={newTableName}
							onChange={(e) => setNewTableName(e.target.value)}
							placeholder="table_name"
							autoFocus
							disabled={isRenaming}
							onKeyDown={(e) => {
								if (e.key === "Enter" && !isDisabled && !isRenaming) {
									onRename();
								}
							}}
						/>
					</div>
				</div>

				<DialogFooter className="gap-2">
					<Button
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={isRenaming}
					>
						Cancel
					</Button>
					<Button
						onClick={onRename}
						disabled={isDisabled || isRenaming}
					>
						{isRenaming ? "Renaming..." : "Rename Table"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

const DeleteTableDialog = ({
	isOpen,
	onOpenChange,
	tableName,
	onDelete,
	isDeleting,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	tableName: string;
	onDelete: () => void;
	isDeleting: boolean;
}) => {
	return (
		<Dialog
			open={isOpen}
			onOpenChange={onOpenChange}
		>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Delete Table</DialogTitle>
					<DialogDescription>
						Are you sure you want to delete the table{" "}
						<span className="font-semibold text-foreground">"{tableName}"</span>? This action
						cannot be undone and all data will be permanently lost.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter className="gap-2">
					<Button
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={isDeleting}
					>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={onDelete}
						disabled={isDeleting}
					>
						{isDeleting ? "Deleting..." : "Delete Table"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

const ForceDeleteTableDialog = ({
	isOpen,
	onOpenChange,
	tableName,
	relatedRecords,
	onForceDelete,
	onCancel,
	isDeleting,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	tableName: string;
	relatedRecords: RelatedRecord[];
	onForceDelete: () => void;
	onCancel: () => void;
	isDeleting: boolean;
}) => {
	return (
		<Dialog
			open={isOpen}
			onOpenChange={onOpenChange}
		>
			<DialogContent className="max-w-xl! max-h-[calc(100vh-1rem)]!">
				<DialogHeader>
					<DialogTitle>Cannot Delete - Foreign Key Constraint</DialogTitle>
					<DialogDescription>
						The table <span className="font-semibold text-foreground">"{tableName}"</span>{" "}
						cannot be deleted because it is referenced by records in other tables. You can
						either cancel the operation or force delete, which will also delete all related
						records.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4 max-h-64 overflow-y-auto overscroll-contain">
					{relatedRecords.map((related, idx) => (
						<div
							key={`${related.tableName}-${related.columnName}-${idx}`}
							className="border border-border rounded-md p-3"
						>
							<div className="font-medium text-sm mb-2">
								Table: <span className="text-primary">{related.tableName}</span>
								<span className="text-muted-foreground ml-2">
									({related.records.length} record
									{related.records.length !== 1 ? "s" : ""})
								</span>
							</div>
							<div className="text-xs text-muted-foreground mb-2">
								References column: {related.columnName}
							</div>
							<div className="bg-muted rounded p-2 text-xs overflow-x-auto">
								<pre className="whitespace-pre-wrap">
									{JSON.stringify(related.records.slice(0, 5), null, 2)}
									{related.records.length > 5 && (
										<div className="text-muted-foreground mt-2">
											... and {related.records.length - 5} more
										</div>
									)}
								</pre>
							</div>
						</div>
					))}
				</div>

				<DialogFooter className="gap-2">
					<Button
						variant="outline"
						onClick={onCancel}
						disabled={isDeleting}
					>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={onForceDelete}
						disabled={isDeleting}
					>
						{isDeleting ? "Deleting..." : "Force Delete All"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};
