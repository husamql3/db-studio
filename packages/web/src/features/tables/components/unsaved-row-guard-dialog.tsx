import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { useUnsavedRowGuard } from "../hooks/use-unsaved-row-guard";

export const UnsavedRowGuardDialog = ({ scopeId }: { scopeId: string }) => {
	const { isBlocked, discardAndContinue, keepEditing } = useUnsavedRowGuard(scopeId);

	return (
		<DiscardChangesDialog
			open={isBlocked}
			description="Your edits are not saved to the database yet. Leaving discards them."
			onDiscard={discardAndContinue}
			onKeepEditing={keepEditing}
		/>
	);
};
