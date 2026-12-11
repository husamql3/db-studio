import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";
import type { RecordFormValues } from "../utils/record-form";

type AddRecordStore = {
	/** Values the add-record form opens with, such as a duplicated row's. */
	prefill: RecordFormValues | null;
};

export const useAddRecordStore = create<AddRecordStore>()(() => ({ prefill: null }));

export const openAddRecord = (prefill?: RecordFormValues) => {
	useAddRecordStore.setState({ prefill: prefill ?? null });
	useOverlayStore.getState().openOverlay("records.add-record");
};

onConnectionReset(() => useAddRecordStore.setState(useAddRecordStore.getInitialState(), true));
