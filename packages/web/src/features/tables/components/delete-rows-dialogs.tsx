import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@db-studio/ui/alert-dialog";
import { Button } from "@db-studio/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@db-studio/ui/dialog";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRef } from "@/utils/table-id";
import { useDeleteCells } from "../hooks/use-delete-cell";
import { useDeleteRowsStore } from "../stores/delete-rows.store";
import { RelatedRecordsView } from "./related-records-view";

/**
 * The delete confirmation for the rows `openDeleteRows` names, then, when other rows reference
 * them, the offer to delete those too. Each closes once its delete succeeds.
 */
export const DeleteRowsDialogs = ({
	tableName,
	schemaName,
	onDeleted,
}: TableRef & { onDeleted: () => void }) => {
	const { rows, relatedRecords } = useDeleteRowsStore();
	const { openOverlay, closeOverlay, isOverlayOpen } = useOverlayStore();
	const { deleteCells, isDeletingCells } = useDeleteCells({ tableName, schemaName });

	const remove = async (force: boolean) => {
		const result = await deleteCells(rows, { force });

		if (!result) return;

		closeOverlay(force ? "tables.force-delete-rows" : "tables.delete-rows");

		if (result.fkViolation) {
			useDeleteRowsStore.setState({ relatedRecords: result.relatedRecords });
			openOverlay("tables.force-delete-rows");
		} else {
			onDeleted();
		}
	};

	return (
		<>
			<AlertDialog
				open={isOverlayOpen("tables.delete-rows")}
				onOpenChange={(open) => {
					if (!open && !isDeletingCells) closeOverlay("tables.delete-rows");
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							Delete {rows.length === 1 ? "Record" : "Records"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							Are you sure you want to delete{" "}
							{rows.length === 1 ? "this record" : `${rows.length} records`} from "{tableName}
							"? This action cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={isDeletingCells}>Cancel</AlertDialogCancel>
						<Button
							variant="destructive"
							onClick={() => void remove(false)}
							disabled={isDeletingCells}
						>
							{isDeletingCells ? "Deleting..." : "Delete"}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog
				open={isOverlayOpen("tables.force-delete-rows")}
				onOpenChange={(open) => {
					if (!open && !isDeletingCells) closeOverlay("tables.force-delete-rows");
				}}
			>
				<DialogContent className="max-w-2xl z-500">
					<DialogHeader>
						<DialogTitle>Cannot Delete - Foreign Key Constraint</DialogTitle>
						<DialogDescription>
							The selected records cannot be deleted because they are referenced by records in
							other tables. You can either cancel the operation or force delete, which will
							also delete all related records.
						</DialogDescription>
					</DialogHeader>

					<RelatedRecordsView relatedRecords={relatedRecords} />

					<DialogFooter className="gap-2">
						<Button
							variant="outline"
							onClick={() => closeOverlay("tables.force-delete-rows")}
							disabled={isDeletingCells}
						>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => void remove(true)}
							disabled={isDeletingCells}
						>
							{isDeletingCells ? "Deleting..." : "Force Delete All"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
};
