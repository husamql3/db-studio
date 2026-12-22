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

/** Asks before unsaved edits are thrown away; closing it any other way keeps editing. */
export const DiscardChangesDialog = ({
	open,
	description,
	onDiscard,
	onKeepEditing,
}: {
	open: boolean;
	description: string;
	onDiscard: () => void;
	onKeepEditing: () => void;
}) => (
	<AlertDialog
		open={open}
		onOpenChange={(isOpen) => {
			if (!isOpen) onKeepEditing();
		}}
	>
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
				<AlertDialogDescription>{description}</AlertDialogDescription>
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Keep editing</AlertDialogCancel>
				<AlertDialogAction onClick={onDiscard}>Discard changes</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
);
