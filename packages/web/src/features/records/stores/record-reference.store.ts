import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRef } from "@/utils/table-id";

/** The referenced table the picker lists, and where the picked value goes. */
type RecordReference = TableRef & {
	/** The add-record field the picked value goes into. */
	columnName: string;
	referencedColumn: string;
};

type RecordReferenceStore = {
	reference: RecordReference | null;
	clearRecordReference: () => void;
};

export const useRecordReferenceStore = create<RecordReferenceStore>()((set) => ({
	reference: null,
	clearRecordReference: () => set({ reference: null }),
}));

export const openRecordReference = (reference: RecordReference) => {
	useRecordReferenceStore.setState({ reference });
	useOverlayStore.getState().openOverlay("records.record-reference");
};

onConnectionReset(() =>
	useRecordReferenceStore.setState(useRecordReferenceStore.getInitialState(), true),
);
