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
import { useState } from "react";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRenameColumn } from "../hooks/use-rename-column";
import { useSchemaEditStore } from "../stores/schema-edit.store";
import { columnNameSchema } from "./column-fields/column-field";

type Table = { tableName: string; schemaName: string | undefined };

/** Renames the column `openRenameColumn` names, in `table`. */
export const RenameColumnDialog = (table: Table) => {
	const { renamingColumn } = useSchemaEditStore();
	const { closeOverlay, isOverlayOpen } = useOverlayStore();

	return (
		<Dialog
			open={isOverlayOpen("schema.rename-column")}
			onOpenChange={(open) => {
				if (!open) closeOverlay("schema.rename-column");
			}}
		>
			<DialogContent className="max-w-md">
				{renamingColumn !== null && (
					<RenameColumnForm
						{...table}
						columnName={renamingColumn}
						onClose={() => closeOverlay("schema.rename-column")}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
};

/** Rendered inside the dialog, so the typed name resets when it closes. */
const RenameColumnForm = ({
	tableName,
	schemaName,
	columnName,
	onClose,
}: Table & { columnName: string; onClose: () => void }) => {
	const { renameColumn, isRenamingColumn } = useRenameColumn({
		tableName,
		schemaName,
		columnName,
	});

	const [newColumnName, setNewColumnName] = useState(columnName);
	const parsed = columnNameSchema.safeParse(newColumnName);
	const name = parsed.success && parsed.data !== columnName ? parsed.data : null;

	const rename = async (newName: string) => {
		if (await renameColumn({ newColumnName: newName })) onClose();
	};

	return (
		<>
			<DialogHeader>
				<DialogTitle>Rename Column</DialogTitle>
				<DialogDescription>
					Update the column name while keeping the rest of the schema unchanged.
				</DialogDescription>
			</DialogHeader>

			<div className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="current-column-name">Current name</Label>
					<Input
						id="current-column-name"
						value={columnName}
						readOnly
						disabled
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="new-column-name">New name</Label>
					<Input
						id="new-column-name"
						value={newColumnName}
						onChange={(e) => setNewColumnName(e.target.value)}
						placeholder="column_name"
						autoFocus
					/>
				</div>
			</div>

			<DialogFooter className="gap-2">
				<Button
					variant="outline"
					onClick={onClose}
					disabled={isRenamingColumn}
				>
					Cancel
				</Button>
				<Button
					onClick={() => name && rename(name)}
					disabled={!name || isRenamingColumn}
				>
					{isRenamingColumn ? "Renaming..." : "Rename Column"}
				</Button>
			</DialogFooter>
		</>
	);
};
