import { Alert } from "@db-studio/ui/alert";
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
import { useState } from "react";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRedisKeyMutations } from "../hooks/use-redis-browser";

type DeleteKeyProps = {
	/** The key as the URL names it. */
	keyParam: string;
	/** The revision the screen shows; the server refuses the delete once the key changed. */
	revision: string;
	label: string;
	onDeleted: () => void;
};

const close = () => useOverlayStore.getState().closeOverlay("redis-browser.delete-key");

export const RedisDeleteKeyDialog = (props: DeleteKeyProps) => {
	const { isOverlayOpen } = useOverlayStore();

	return (
		<AlertDialog
			open={isOverlayOpen("redis-browser.delete-key")}
			onOpenChange={(open) => {
				if (!open) close();
			}}
		>
			<AlertDialogContent>
				<DeleteKeyConfirm {...props} />
			</AlertDialogContent>
		</AlertDialog>
	);
};

// Rendered inside the dialog, which unmounts its content on close, so a conflict never
// carries over to the next delete.
const DeleteKeyConfirm = ({ keyParam, revision, label, onDeleted }: DeleteKeyProps) => {
	const { deleteKey, isPending } = useRedisKeyMutations();
	const [conflict, setConflict] = useState(false);

	const remove = async () => {
		const result = await deleteKey(keyParam, revision, conflict);

		if (result instanceof Error) {
			if (result.status === 412) setConflict(true);

			return;
		}

		close();
		onDeleted();
	};

	return (
		<>
			<AlertDialogHeader>
				<AlertDialogTitle>Delete key</AlertDialogTitle>
				<AlertDialogDescription>
					Are you sure you want to delete{" "}
					<code className="break-all text-foreground">{label || "(empty key)"}</code>? This
					action cannot be undone.
				</AlertDialogDescription>
			</AlertDialogHeader>
			{conflict && (
				<Alert
					variant="warning"
					title="Revision conflict"
					message="This key changed on the server. Cancel and reload it, or delete it anyway."
					className="rounded-sm py-2"
				/>
			)}
			<AlertDialogFooter>
				<AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
				<Button
					variant="destructive"
					disabled={isPending}
					onClick={remove}
				>
					{conflict ? "Delete anyway" : "Delete"}
				</Button>
			</AlertDialogFooter>
		</>
	);
};
