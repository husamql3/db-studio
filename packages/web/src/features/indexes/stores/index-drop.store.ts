import type { IndexInfoSchemaType } from "@db-studio/shared/types";
import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

type IndexDropState = { droppingIndex: IndexInfoSchemaType | null };

export const useIndexDropStore = create<IndexDropState>()(() => ({ droppingIndex: null }));

export const openDropIndex = (index: IndexInfoSchemaType) => {
	useIndexDropStore.setState({ droppingIndex: index });
	useOverlayStore.getState().openOverlay("indexes.drop-index");
};

onConnectionReset(() => useIndexDropStore.setState(useIndexDropStore.getInitialState(), true));
