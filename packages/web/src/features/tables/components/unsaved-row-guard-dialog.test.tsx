import {
	createBrowserHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRowDetailsStore } from "../stores/row-details.store";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { UnsavedRowGuardDialog } from "./unsaved-row-guard-dialog";

/*
 * Failure modes:
 * - Leaving the table drops an unsaved row draft or staged cell edits without asking.
 * - "Keep editing" leaves anyway, or closes the row's sheet.
 * - Discarding leaves the row's own confirmation open, or drops another table's staged edits.
 * - Paging, sorting or filtering, which keep the staged edits on screen, asks first.
 * - Closing the tab while edits are staged loses them without the browser asking.
 */

const SCOPE = { id: "customers", keyColumns: ["id"] };
const OTHER_SCOPE = { id: "orders", keyColumns: ["id"] };

const stageEdit = (scope = SCOPE) =>
	useUpdateCellStore
		.getState()
		.setUpdate({ id: 1, name: "Ada" }, "name", "Ada King", "Ada", scope);

/** The row-details sheet open on row 0 with an unsaved edit. */
const openDirtyRow = () => {
	useRowDetailsStore.getState().request(0);
	useRowDetailsStore.getState().setDirty(true);
};

/** The guard on the customers table's page, in the browser's history; resolves to the router. */
const renderGuard = async () => {
	window.history.replaceState(null, "", "/table/customers");
	const rootRoute = createRootRoute();

	const tableRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/table/$table",
		component: () => (
			<>
				<p>Table page</p>
				<UnsavedRowGuardDialog scopeId={SCOPE.id} />
			</>
		),
	});

	const router = createRouter({
		routeTree: rootRoute.addChildren([tableRoute]),
		history: createBrowserHistory(),
	});

	render(<RouterProvider router={router} />);
	await screen.findByText("Table page");

	return router;
};

type Router = Awaited<ReturnType<typeof renderGuard>>;

const openTable = (router: Router, table: string) =>
	act(() => {
		void router.navigate({ to: "/table/$table", params: { table } });
	});

/** Another page of the customers table: the same path, another search, as the grid's URL state. */
const turnPage = (router: Router) =>
	act(() => router.history.push("/table/customers?cursor=c2"));

/** Whether the browser would ask before the tab closes. */
const closingTheTabAsks = () => {
	const event = new Event("beforeunload", { cancelable: true });
	window.dispatchEvent(event);

	return event.defaultPrevented;
};

describe("UnsavedRowGuardDialog", () => {
	beforeEach(() => {
		useOverlayStore.setState({ openOverlays: [] });
		useRowDetailsStore.getState().closeRowDetails();
		useUpdateCellStore.getState().clearUpdates();
	});

	it("lets the user leave without asking while nothing is unsaved", async () => {
		const router = await renderGuard();

		expect(closingTheTabAsks()).toBe(false);
		openTable(router, "orders");

		await waitFor(() => expect(router.state.location.pathname).toBe("/table/orders"));
		expect(screen.queryByText("Discard unsaved changes?")).not.toBeInTheDocument();
	});

	it("asks before an unsaved row draft is left, and keeps it when the user keeps editing", async () => {
		openDirtyRow();
		const router = await renderGuard();

		expect(closingTheTabAsks()).toBe(true);
		openTable(router, "orders");
		await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));

		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
		expect(router.state.location.pathname).toBe("/table/customers");
		expect(useRowDetailsStore.getState().isDirty).toBe(true);
		expect(useOverlayStore.getState().openOverlays).toEqual(["tables.row-details"]);
	});

	// Browser back to the same table's previous filters, while "Change the primary key?" is up.
	it("closes the row's sheet and its open confirmation when the draft is discarded", async () => {
		openDirtyRow();
		useOverlayStore.getState().openOverlay("tables.row-change-primary-key");
		const router = await renderGuard();

		turnPage(router);
		await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));

		await waitFor(() => expect(router.state.location.search).toEqual({ cursor: "c2" }));
		expect(useRowDetailsStore.getState().isDirty).toBe(false);
		expect(useOverlayStore.getState().openOverlays).toEqual([]);
	});

	it("asks before leaving the table with staged cell edits, then drops only that table's", async () => {
		stageEdit();
		stageEdit(OTHER_SCOPE);
		const router = await renderGuard();

		openTable(router, "orders");
		await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));

		await waitFor(() => expect(router.state.location.pathname).toBe("/table/orders"));
		expect(useUpdateCellStore.getState().getUpdateCount(SCOPE.id)).toBe(0);
		expect(useUpdateCellStore.getState().getUpdateCount(OTHER_SCOPE.id)).toBe(1);
	});

	it("lets paging, sorting and filtering through with staged cell edits", async () => {
		stageEdit();
		const router = await renderGuard();

		turnPage(router);

		await waitFor(() => expect(router.state.location.search).toEqual({ cursor: "c2" }));
		expect(screen.queryByText("Discard unsaved changes?")).not.toBeInTheDocument();
		expect(useUpdateCellStore.getState().getUpdateCount(SCOPE.id)).toBe(1);
	});

	it("asks before closing the tab while any table has staged cell edits", async () => {
		stageEdit(OTHER_SCOPE);
		await renderGuard();

		expect(closingTheTabAsks()).toBe(true);
	});

	it("keeps staged cell edits when a dirty row draft is discarded on a page change", async () => {
		openDirtyRow();
		stageEdit();
		const router = await renderGuard();

		turnPage(router);
		await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));

		await waitFor(() => expect(router.state.location.search).toEqual({ cursor: "c2" }));
		expect(useRowDetailsStore.getState().isDirty).toBe(false);
		expect(useUpdateCellStore.getState().getUpdateCount(SCOPE.id)).toBe(1);
	});
});
