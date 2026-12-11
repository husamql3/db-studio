import type { RelatedRecord } from "@db-studio/shared/types";
import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRef } from "@/utils/table-id";

/** The table the dialogs act on; the palette and every sidebar row share one set of dialogs. */
export const useDialogTable = create<{
	table: TableRef | null;
	relatedRecords: RelatedRecord[];
}>()(() => ({ table: null, relatedRecords: [] }));

export const openTableDialog = (dialog: "rename" | "delete", table: TableRef) => {
	useDialogTable.setState({ table, relatedRecords: [] });
	useOverlayStore.getState().openOverlay(`tables.${dialog}-table`);
};

onConnectionReset(() => useDialogTable.setState(useDialogTable.getInitialState(), true));
