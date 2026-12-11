import { Button } from "@db-studio/ui/button";
import { Checkbox } from "@db-studio/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@db-studio/ui/dialog";
import { Label } from "@db-studio/ui/label";
import { useState } from "react";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useOverlayStore } from "@/stores/overlay.store";
import { useDeleteColumn } from "../hooks/use-delete-column";
import { useSchemaEditStore } from "../stores/schema-edit.store";

type Table = { tableName: string; schemaName: string | undefined };

/** The drop confirmation for the column `openDropColumn` names, in `table`. */
export const DropColumnDialog = (table: Table) => {
	const { droppingColumn } = useSchemaEditStore();
	const { closeOverlay, isOverlayOpen } = useOverlayStore();

	return (
		<Dialog
			open={isOverlayOpen("schema.drop-column")}
			onOpenChange={(open) => {
				if (!open) closeOverlay("schema.drop-column");
			}}
		>
			<DialogContent className="max-w-md">
				{droppingColumn !== null && (
					<DropColumnConfirm
						{...table}
						columnName={droppingColumn}
						onClose={() => closeOverlay("schema.drop-column")}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
};

/** Rendered inside the dialog, so the cascade choice resets when it closes. */
const DropColumnConfirm = ({
	tableName,
	schemaName,
	columnName,
	onClose,
}: Table & { columnName: string; onClose: () => void }) => {
	const { deleteColumn, isDeletingColumn } = useDeleteColumn();
	const [cascade, setCascade] = useState(false);
	const cascadeOffered = useDatabaseEngine()?.dropColumnCascade;

	const handleDrop = async () => {
		if (await deleteColumn({ tableName, schemaName, columnName, cascade })) onClose();
	};

	return (
		<>
			<DialogHeader>
				<DialogTitle>Drop Column</DialogTitle>
				<DialogDescription>
					Are you sure you want to drop the column{" "}
					<span className="font-semibold text-foreground">"{columnName}"</span>? This action
					cannot be undone and permanently removes the data stored in it.
				</DialogDescription>
			</DialogHeader>

			{cascadeOffered && (
				<div className="flex gap-3 rounded-lg border border-border p-3">
					<Checkbox
						id="drop-column-cascade"
						checked={cascade}
						onCheckedChange={(checked) => setCascade(checked === true)}
					/>
					<div className="space-y-1">
						<Label
							htmlFor="drop-column-cascade"
							className="cursor-pointer"
						>
							Drop with CASCADE
						</Label>
						<p className="text-xs text-muted-foreground">
							Also remove dependent indexes, constraints, and foreign key references.
						</p>
					</div>
				</div>
			)}

			<DialogFooter className="gap-2">
				<Button
					variant="outline"
					onClick={onClose}
					disabled={isDeletingColumn}
				>
					Cancel
				</Button>
				<Button
					variant="destructive"
					onClick={handleDrop}
					disabled={isDeletingColumn}
				>
					{isDeletingColumn ? "Dropping..." : "Drop Column"}
				</Button>
			</DialogFooter>
		</>
	);
};
