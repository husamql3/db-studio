import { create } from "zustand";
import { useOverlayStore } from "@/stores/overlay.store";

/** The text a bulk insert reads; `auto` tells CSV from JSON by the content. */
export type BulkInsertFormat = "auto" | "csv" | "excel" | "json";

export const useBulkInsertStore = create<{ format: BulkInsertFormat }>()(() => ({
	format: "auto",
}));

export const openBulkInsert = (format: BulkInsertFormat) => {
	useBulkInsertStore.setState({ format });
	useOverlayStore.getState().openOverlay("records.bulk-insert");
};
