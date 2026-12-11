import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRowDetailsStore } from "../stores/row-details.store";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { UnsavedRowGuardDialog } from "./unsaved-row-guard-dialog";

type Location = { pathname: string };

type BlockArgs = { current: Location; next: Location };

const blocker = vi.hoisted(() => ({
	shouldBlockFn: undefined as undefined | ((args: BlockArgs) => boolean),
	enableBeforeUnload: undefined as undefined | (() => boolean),
	status: "idle" as "idle" | "blocked",
	current: undefined as Location | undefined,
	next: undefined as Location | undefined,
	proceed: vi.fn(),
	reset: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	useBlocker: (opts: {
		shouldBlockFn: (args: BlockArgs) => boolean;
		enableBeforeUnload: () => boolean;
	}) => {
		blocker.shouldBlockFn = opts.shouldBlockFn;
		blocker.enableBeforeUnload = opts.enableBeforeUnload;

		return {
			status: blocker.status,
			current: blocker.current,
			next: blocker.next,
			proceed: blocker.proceed,
			reset: blocker.reset,
		};
	},
}));

const SCOPE = { id: "customers", keyColumns: ["id"] };
const OTHER_SCOPE = { id: "orders", keyColumns: ["id"] };
const customers = { pathname: "/table/customers" };
const orders = { pathname: "/table/orders" };
const nextPage = { pathname: "/table/customers" };

const stageEdit = (scope = SCOPE) =>
	useUpdateCellStore
		.getState()
		.setUpdate({ id: 1, name: "Ada" }, "name", "Ada King", "Ada", scope);

/** The row-details sheet open on row 0 with an unsaved edit. */
const openDirtyRow = () => {
	useRowDetailsStore.getState().request(0);
	useRowDetailsStore.getState().setDirty(true);
};

const renderGuard = () => render(<UnsavedRowGuardDialog scopeId={SCOPE.id} />);

describe("UnsavedRowGuardDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		blocker.status = "idle";
		useOverlayStore.setState({ openOverlays: [] });
		blocker.current = undefined;
		blocker.next = undefined;
		useRowDetailsStore.getState().closeRowDetails();
		useUpdateCellStore.getState().clearUpdates();
	});

	it("lets navigation through while the row draft is clean", () => {
		renderGuard();

		expect(blocker.shouldBlockFn?.({ current: customers, next: orders })).toBe(false);
		expect(blocker.enableBeforeUnload?.()).toBe(false);
		expect(screen.queryByText("Discard unsaved changes?")).not.toBeInTheDocument();
	});

	it("blocks navigation once the row draft is dirty", () => {
		renderGuard();

		useRowDetailsStore.getState().setDirty(true);

		expect(blocker.shouldBlockFn?.({ current: customers, next: orders })).toBe(true);
		expect(blocker.enableBeforeUnload?.()).toBe(true);
	});

	it("keeps the draft when the prompt is dismissed", async () => {
		const user = userEvent.setup();
		blocker.status = "blocked";
		openDirtyRow();
		renderGuard();

		await user.click(screen.getByRole("button", { name: "Keep editing" }));

		expect(blocker.reset).toHaveBeenCalledTimes(1);
		expect(blocker.proceed).not.toHaveBeenCalled();
		expect(useRowDetailsStore.getState().isDirty).toBe(true);
		expect(useOverlayStore.getState().openOverlays).toContain("tables.row-details");
	});

	it("closes the sheet and resumes navigation when the draft is discarded", async () => {
		const user = userEvent.setup();
		blocker.status = "blocked";
		openDirtyRow();
		renderGuard();

		await user.click(screen.getByRole("button", { name: "Discard changes" }));

		expect(blocker.proceed).toHaveBeenCalledTimes(1);
		expect(useRowDetailsStore.getState().isDirty).toBe(false);
		expect(useOverlayStore.getState().openOverlays).not.toContain("tables.row-details");
	});

	it("closes the row's open confirmation along with the discarded draft", async () => {
		// Browser back to the same table's previous filters, while "Change the primary key?" is up.
		const user = userEvent.setup();
		blocker.status = "blocked";
		blocker.current = customers;
		blocker.next = nextPage;
		openDirtyRow();
		useOverlayStore.getState().openOverlay("tables.row-change-primary-key");
		renderGuard();

		await user.click(screen.getByRole("button", { name: "Discard changes" }));

		expect(blocker.proceed).toHaveBeenCalledTimes(1);
		expect(useOverlayStore.getState().openOverlays).toEqual([]);
	});

	it("blocks leaving the table while it has staged cell edits", () => {
		renderGuard();

		stageEdit();

		expect(blocker.shouldBlockFn?.({ current: customers, next: orders })).toBe(true);
	});

	it("lets paging, sorting and filtering through with staged cell edits", () => {
		renderGuard();

		stageEdit();

		expect(blocker.shouldBlockFn?.({ current: customers, next: nextPage })).toBe(false);
	});

	it("asks before closing the tab while any table has staged cell edits", () => {
		renderGuard();

		stageEdit(OTHER_SCOPE);

		expect(blocker.enableBeforeUnload?.()).toBe(true);
	});

	it("drops only the left table's staged edits when they are discarded", async () => {
		const user = userEvent.setup();
		blocker.status = "blocked";
		blocker.current = customers;
		blocker.next = orders;
		stageEdit();
		stageEdit(OTHER_SCOPE);
		renderGuard();

		await user.click(screen.getByRole("button", { name: "Discard changes" }));

		expect(blocker.proceed).toHaveBeenCalledTimes(1);
		expect(useUpdateCellStore.getState().getUpdateCount(SCOPE.id)).toBe(0);
		expect(useUpdateCellStore.getState().getUpdateCount(OTHER_SCOPE.id)).toBe(1);
	});

	it("keeps staged cell edits when a dirty row draft is discarded on a page change", async () => {
		const user = userEvent.setup();
		blocker.status = "blocked";
		blocker.current = customers;
		blocker.next = nextPage;
		openDirtyRow();
		stageEdit();
		renderGuard();

		await user.click(screen.getByRole("button", { name: "Discard changes" }));

		expect(useRowDetailsStore.getState().isDirty).toBe(false);
		expect(useUpdateCellStore.getState().getUpdateCount(SCOPE.id)).toBe(1);
	});
});
