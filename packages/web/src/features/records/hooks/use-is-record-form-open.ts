import { useOverlayStore } from "@/stores/overlay.store";

/** Whether a form that writes records is open: every `records.` overlay is one. */
export const useIsRecordFormOpen = () =>
	useOverlayStore(({ openOverlays }) => openOverlays.some((id) => id.startsWith("records.")));
