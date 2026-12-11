import { useOverlayStore } from "@/stores/overlay.store";

const RECORD_FORMS = [
	"records.add-record",
	"records.bulk-insert",
	"records.bulk-insert-csv",
	"records.bulk-insert-excel",
	"records.bulk-insert-json",
	"records.record-reference",
] as const;

/** Whether a form that writes records is open. */
export const useIsRecordFormOpen = () =>
	useOverlayStore(({ openOverlays }) =>
		RECORD_FORMS.some((form) => openOverlays.includes(form)),
	);
