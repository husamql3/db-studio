/**
 * Failure mode: a staged DEFAULT shows its internal marker object instead of the DEFAULT label
 * the grid cell shows.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { CELL_DEFAULT } from "@/utils/cell-codec";
import { fakeServer } from "../../../../../tests/api";
import { column } from "../../../../../tests/column";
import { useUpdateCellStore } from "../../stores/update-cell.store";
import { ReviewBtn } from "./review-btn";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

const cols = [column("id", { dataType: "number", isPrimaryKey: true }), column("note")];
const row = { id: 1, note: "Ada" };
const scope = { id: JSON.stringify(["shop", null, "users"]), keyColumns: ["id"] };

const renderReview = () =>
	render(
		<QueryClientProvider client={new QueryClient()}>
			<ReviewBtn tableName="users" />
		</QueryClientProvider>,
	);

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
	useUpdateCellStore.getState().clearUpdates();
	fakeServer({ "GET /tables/users/columns": { data: { data: cols } } });
});

describe("ReviewBtn", () => {
	it("shows a staged column default as DEFAULT", async () => {
		useUpdateCellStore.getState().setUpdate(row, "note", CELL_DEFAULT, "Ada", scope);
		renderReview();

		await userEvent.click(screen.getByRole("button", { name: "Review unsaved changes" }));
		const added = within(await screen.findByRole("dialog")).getByRole("insertion");

		expect(added.textContent).toBe("+DEFAULT");
	});
});
