import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";

type OverlayId =
	| "table-builder.create-table"
	| "table-builder.add-foreign-key"
	| "schema.add-column"
	| "schema.edit-column"
	| "schema.rename-column"
	| "schema.drop-column"
	| "schema.edit-table"
	| "schema.edit-table-discard-changes"
	| "indexes.create-index"
	| "indexes.drop-index"
	| "records.add-record"
	| "records.bulk-insert"
	| "records.record-reference"
	| "tables.filter"
	| "tables.row-details"
	| "tables.row-discard-changes"
	| "tables.row-change-primary-key"
	| "tables.delete-rows"
	| "tables.force-delete-rows"
	| "tables.rename-table"
	| "tables.delete-table"
	| "tables.force-delete-table"
	| "tables.fk-preview"
	| "connections.reset-sample"
	| "command-palette.dialog"
	| "redis-browser.create-key"
	| "redis-browser.delete-key"
	| "settings.app"
	| "ai-assistant.chat";

type OverlayState = {
	openOverlays: OverlayId[];
	openOverlay: (id: OverlayId) => void;
	closeOverlay: (id: OverlayId) => void;
	closeAllOverlays: () => void;
	isOverlayOpen: (id: OverlayId) => boolean;
};

export const useOverlayStore = create<OverlayState>()((set, get) => ({
	openOverlays: [],

	openOverlay: (id) =>
		set((state) => {
			if (state.openOverlays.includes(id)) {
				return {
					openOverlays: [...state.openOverlays.filter((o) => o !== id), id],
				};
			}

			return { openOverlays: [...state.openOverlays, id] };
		}),

	closeOverlay: (id) =>
		set((state) => ({ openOverlays: state.openOverlays.filter((o) => o !== id) })),

	closeAllOverlays: () => set({ openOverlays: [] }),

	isOverlayOpen: (id) => get().openOverlays.includes(id),
}));

onConnectionReset(() => useOverlayStore.getState().closeAllOverlays());
