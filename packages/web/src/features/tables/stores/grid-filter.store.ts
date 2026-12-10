import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

type GridFilterStore = {
	/** The column the open filter popup starts a new row on; null opens it on the applied filters. */
	column: string | null;
};

export const useGridFilterStore = create<GridFilterStore>()(() => ({ column: null }));

/** Opens the grid's filter popup, on a new row for `column` when one is given. */
export const openGridFilter = (column?: string) => {
	useGridFilterStore.setState({ column: column ?? null });
	useOverlayStore.getState().openOverlay("tables.filter");
};

onConnectionReset(() => useGridFilterStore.setState({ column: null }));
