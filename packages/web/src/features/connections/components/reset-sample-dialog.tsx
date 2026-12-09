import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@db-studio/ui/alert-dialog";

/** Confirms putting the sample database back to its seeded rows; the user's edits are lost. */
export const ResetSampleDialog = ({
	open,
	onOpenChange,
	onConfirm,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onConfirm: () => void;
}) => (
	<AlertDialog
		open={open}
		onOpenChange={onOpenChange}
	>
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle>Reset sample database</AlertDialogTitle>
				<AlertDialogDescription>
					Every table goes back to its original rows. Your edits to the sample are lost.
				</AlertDialogDescription>
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Cancel</AlertDialogCancel>
				<AlertDialogAction
					variant="destructive"
					onClick={onConfirm}
				>
					Reset
				</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
);
