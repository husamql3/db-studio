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
import { useUnsavedRowGuard } from "../hooks/use-unsaved-row-guard";

export const UnsavedRowGuardDialog = ({ scopeId }: { scopeId: string }) => {
	const { isBlocked, discardAndContinue, keepEditing } = useUnsavedRowGuard(scopeId);

	return (
		<AlertDialog
			open={isBlocked}
			onOpenChange={(isOpen) => {
				if (!isOpen) keepEditing();
			}}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
					<AlertDialogDescription>
						Your edits are not saved to the database yet. Leaving discards them.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Keep editing</AlertDialogCancel>
					<AlertDialogAction onClick={discardAndContinue}>Discard changes</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
};
