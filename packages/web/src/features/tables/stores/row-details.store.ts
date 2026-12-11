import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

/** What the sheet does next: show another row, close, or ask to delete the row. */
export type RowDetailsAction = number | "close" | "delete";

type RowDetailsStore = {
	/** The open row's index among the visible rows; null while the sheet is closed. */
	rowIndex: number | null;
	isDirty: boolean;
	/** The action waiting on "Discard unsaved changes?", which is open while it is set. */
	pendingAction: RowDetailsAction | null;
	/** Runs the action, asking first when it would drop unsaved changes. */
	request: (action: RowDetailsAction) => void;
	discardChanges: () => void;
	keepEditing: () => void;
	/** Closes the sheet and its confirmations, dropping any draft. */
	closeRowDetails: () => void;
	setDirty: (isDirty: boolean) => void;
};

export const useRowDetailsStore = create<RowDetailsStore>()((set, get) => {
	const run = (action: RowDetailsAction) => {
		if (action === "close") get().closeRowDetails();
		else if (action === "delete")
			useOverlayStore.getState().openOverlay("tables.row-delete-record");
		else set({ rowIndex: action, isDirty: false });
	};

	return {
		rowIndex: null,
		isDirty: false,
		pendingAction: null,

		request: (action) => {
			if (action === get().rowIndex) return;

			if (get().isDirty) set({ pendingAction: action });
			else run(action);
		},

		discardChanges: () => {
			const { pendingAction } = get();
			set({ pendingAction: null });

			if (pendingAction !== null) run(pendingAction);
		},

		keepEditing: () => set({ pendingAction: null }),

		closeRowDetails: () => {
			set({ rowIndex: null, isDirty: false, pendingAction: null });
			const { closeOverlay } = useOverlayStore.getState();
			closeOverlay("tables.row-change-primary-key");
			closeOverlay("tables.row-delete-record");
		},

		setDirty: (isDirty) => set({ isDirty }),
	};
});

onConnectionReset(() => useRowDetailsStore.getState().closeRowDetails());
