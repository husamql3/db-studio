import type { RelatedRecord } from "@db-studio/shared/types";
import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRecord } from "../table.types";

type DeleteRowsStore = {
	rows: TableRecord[];
	/** The rows of other tables that reference `rows`, once a delete was refused for them. */
	relatedRecords: RelatedRecord[];
};

export const useDeleteRowsStore = create<DeleteRowsStore>()(() => ({
	rows: [],
	relatedRecords: [],
}));

/** Asks to delete `rows` of the open table, from the grid's selection or the row details. */
export const openDeleteRows = (rows: TableRecord[]) => {
	useDeleteRowsStore.setState({ rows, relatedRecords: [] });
	useOverlayStore.getState().openOverlay("tables.delete-rows");
};

onConnectionReset(() =>
	useDeleteRowsStore.setState(useDeleteRowsStore.getInitialState(), true),
);
