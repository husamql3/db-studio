/**
 * Failure modes:
 * - a staged DEFAULT shows its internal marker object instead of the DEFAULT label the grid
 *   cell shows;
 * - while a save is in flight, Clear, Revert or ⌘Z drop drafts the save is writing, so the grid
 *   shows the stored value until the save lands, and an undo restores nothing.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { CELL_DEFAULT } from "@/utils/cell-codec";
import { fakeServer } from "../../../../../tests/api";
import { column } from "../../../../../tests/column";
import { connectTo } from "../../../../../tests/connection";
import { useUpdateCellStore } from "../../stores/update-cell.store";
import { ClearBtn } from "./clear-btn";
import { ReviewBtn } from "./review-btn";
import { SaveBtn } from "./save-btn";

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

const cols = [column("id", { dataType: "number", isPrimaryKey: true }), column("note")];
const row = { id: 1, note: "Ada" };
const scope = { id: JSON.stringify(["shop", null, "users"]), keyColumns: ["id"] };
const drafts = () => useUpdateCellStore.getState().getUpdates(scope.id);

const renderHeader = () =>
	render(
		<QueryClientProvider client={new QueryClient()}>
			<SaveBtn
				tableName="users"
				schemaName={undefined}
				setRowSelection={() => {}}
			/>
			<ClearBtn
				tableName="users"
				schemaName={undefined}
			/>
			<ReviewBtn
				tableName="users"
				schemaName={undefined}
			/>
		</QueryClientProvider>,
	);

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "shop" });
	connectTo("pg");
	useUpdateCellStore.getState().clearUpdates();
});

describe("ReviewBtn", () => {
	it("shows a staged column default as DEFAULT", async () => {
		fakeServer({ "GET /tables/users/columns": { data: { data: cols } } });
		useUpdateCellStore.getState().setUpdate(row, "note", CELL_DEFAULT, "Ada", scope);
		renderHeader();

		await userEvent.click(screen.getByRole("button", { name: "Review unsaved changes" }));
		const added = within(await screen.findByRole("dialog")).getByRole("insertion");

		expect(added.textContent).toBe("+DEFAULT");
	});

	it("keeps every draft while a save is in flight", async () => {
		// The save answers only once released.
		let release = () => {};
		const held = new Promise<void>((resolve) => (release = resolve));

		const sent = fakeServer({
			"GET /tables/users/columns": { data: { data: cols } },
			"PATCH /records": async () => {
				await held;

				return { data: { data: "Updated 1 record" } };
			},
		});

		useUpdateCellStore.getState().setUpdate(row, "note", "Grace", "Ada", scope);
		renderHeader();
		const user = userEvent.setup();

		await waitFor(() => expect(sent).toHaveLength(1));
		const save = screen.getByRole("button", { name: "Save changes to the table" });
		await user.click(save);
		await waitFor(() => expect(save).toBeDisabled());

		expect(screen.getByRole("button", { name: "Clear changes to the table" })).toBeDisabled();
		await user.keyboard("{Meta>}z{/Meta}");
		await user.click(screen.getByRole("button", { name: "Review unsaved changes" }));
		expect(await screen.findByRole("button", { name: "Revert note" })).toBeDisabled();
		expect(drafts()).toHaveLength(1);

		release();
		await waitFor(() => expect(drafts()).toHaveLength(0));
	});
});
