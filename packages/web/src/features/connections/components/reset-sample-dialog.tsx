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
import { useOverlayStore } from "@/stores/overlay.store";
import { useConnect } from "../hooks/use-connections";

/**
 * Confirms putting the sample database back to its seeded rows; the user's edits are lost.
 * Opened with `openOverlay("connections.reset-sample")`.
 */
export const ResetSampleDialog = () => {
	const { isOverlayOpen, closeOverlay } = useOverlayStore();
	const { resetSample } = useConnect();

	return (
		<AlertDialog
			open={isOverlayOpen("connections.reset-sample")}
			onOpenChange={(open) => {
				if (!open) closeOverlay("connections.reset-sample");
			}}
		>
			{/* React bubbles portal clicks to the saved-connection row, which would connect. */}
			<AlertDialogContent onClick={(event) => event.stopPropagation()}>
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
						onClick={() => void resetSample()}
					>
						Reset
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
};
