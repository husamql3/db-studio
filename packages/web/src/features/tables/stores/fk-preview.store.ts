import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRef } from "@/utils/table-id";

/** The rows a foreign-key value points at: the referenced table and column, and the value. */
export type FkPreview = TableRef & { columnName: string; value: string };

export const useFkPreviewStore = create<{ preview: FkPreview | null }>()(() => ({
	preview: null,
}));

export const openFkPreview = (preview: FkPreview) => {
	useFkPreviewStore.setState({ preview });
	useOverlayStore.getState().openOverlay("tables.fk-preview");
};

onConnectionReset(() => useFkPreviewStore.setState(useFkPreviewStore.getInitialState(), true));
