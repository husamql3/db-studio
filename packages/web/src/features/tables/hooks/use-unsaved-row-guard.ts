import { useBlocker } from "@tanstack/react-router";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRowDetailsStore } from "../stores/row-details.store";
import { useUpdateCellStore } from "../stores/update-cell.store";

const leavesPage = (from?: { pathname: string }, to?: { pathname: string }) =>
	from?.pathname !== to?.pathname;

/**
 * Switching table, switching database, or leaving the table route unmounts the row-details
 * sheet and hides the table's staged cell edits, which would drop or strand them without a
 * word. Block the navigation while either is pending so one confirmation decides whether they
 * are thrown away. Staged cell edits survive paging, sorting and filtering (search changes), so
 * they only block a move to another page. Closing or reloading the tab loses every staged edit,
 * so the browser asks first while any exists.
 */
export const useUnsavedRowGuard = (scopeId: string) => {
	const { clearRowDetails } = useRowDetailsStore();
	const { clearUpdates } = useUpdateCellStore();
	const { closeOverlay } = useOverlayStore();

	// Read through getState so the predicates never block on a stale render.
	const { status, current, next, proceed, reset } = useBlocker({
		shouldBlockFn: ({ current, next }) =>
			useRowDetailsStore.getState().isDirty ||
			(leavesPage(current, next) && useUpdateCellStore.getState().getUpdateCount(scopeId) > 0),
		enableBeforeUnload: () =>
			useRowDetailsStore.getState().isDirty || useUpdateCellStore.getState().updates.size > 0,
		withResolver: true,
	});

	return {
		isBlocked: status === "blocked",
		discardAndContinue: () => {
			clearRowDetails();
			closeOverlay("tables.row-details");

			if (leavesPage(current, next)) clearUpdates(scopeId);
			proceed?.();
		},
		keepEditing: () => reset?.(),
	};
};
