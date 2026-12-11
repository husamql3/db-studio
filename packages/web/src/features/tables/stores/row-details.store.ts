import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

/** What the sheet does next: show a row, close, or ask to delete the row. */
type RowDetailsAction = number | "close" | "delete";

/**
 * The row-details sheet's row, draft state and pending discard. The sheet and its dialogs open
 * in the overlay registry; these actions keep the two in step.
 */
type RowDetailsStore = {
	/** The shown row's index among the visible rows; null while the sheet is closed. */
	rowIndex: number | null;
	isDirty: boolean;
	/** The action "Discard unsaved changes?" runs when confirmed. */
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
	const overlays = () => useOverlayStore.getState();

	const run = (action: RowDetailsAction) => {
		if (action === "close") {
			get().closeRowDetails();
		} else if (action === "delete") {
			overlays().openOverlay("tables.row-delete-record");
		} else {
			set({ rowIndex: action, isDirty: false });
			overlays().openOverlay("tables.row-details");
		}
	};

	return {
		rowIndex: null,
		isDirty: false,
		pendingAction: null,

		request: (action) => {
			if (action === get().rowIndex) return;

			if (get().isDirty) {
				set({ pendingAction: action });
				overlays().openOverlay("tables.row-discard-changes");
			} else {
				run(action);
			}
		},

		discardChanges: () => {
			const { pendingAction, keepEditing } = get();
			keepEditing();

			if (pendingAction !== null) run(pendingAction);
		},

		keepEditing: () => {
			set({ pendingAction: null });
			overlays().closeOverlay("tables.row-discard-changes");
		},

		closeRowDetails: () => {
			set({ rowIndex: null, isDirty: false, pendingAction: null });
			const { closeOverlay } = overlays();
			closeOverlay("tables.row-details");
			closeOverlay("tables.row-discard-changes");
			closeOverlay("tables.row-change-primary-key");
			closeOverlay("tables.row-delete-record");
		},

		setDirty: (isDirty) => set({ isDirty }),
	};
});

onConnectionReset(() => useRowDetailsStore.getState().closeRowDetails());
