import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

/** The column row whose foreign key the sheet edits. */
export const useForeignKeyStore = create<{ index: number | null }>()(() => ({ index: null }));

export const openForeignKey = (index: number) => {
	useForeignKeyStore.setState({ index });
	useOverlayStore.getState().openOverlay("table-builder.add-foreign-key");
};

onConnectionReset(() =>
	useForeignKeyStore.setState(useForeignKeyStore.getInitialState(), true),
);
