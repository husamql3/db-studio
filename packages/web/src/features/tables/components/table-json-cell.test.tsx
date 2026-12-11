import type { Cell, Table } from "@tanstack/react-table";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TableRecord } from "@/features/tables/table.types";
import { column } from "../../../../tests/column";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { TableJsonCell } from "./table-cell-variant";

vi.mock("./json-editor", () => ({
	JsonEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
		<textarea
			aria-label="json editor"
			value={value}
			onChange={(event) => onChange(event.target.value)}
		/>
	),
}));

const editScope = { id: "users", keyColumns: ["id"] };
const rowData = { id: 1, metadata: { status: 200 } };

const renderJsonCell = (value: unknown = rowData.metadata) => {
	const cell = {
		id: "1_metadata",
		getValue: () => value,
		row: { id: "1", original: { ...rowData, metadata: value } },
		column: { id: "metadata" },
	} as Cell<TableRecord, unknown>;

	const table = { options: { meta: { editScope } } } as Table<TableRecord>;

	return render(
		<TableJsonCell
			cell={cell}
			table={table}
			rowIndex={0}
			column={column("metadata", { dataType: "json", dataTypeLabel: "jsonb" })}
			isEditing
			isFocused
			isSelected={false}
		/>,
	);
};

const getUpdate = () =>
	useUpdateCellStore.getState().getUpdate(rowData, "metadata", editScope);

describe("TableJsonCell", () => {
	beforeEach(() => {
		useUpdateCellStore.getState().clearUpdates();
	});

	it("does not mark the cell dirty when saving an untouched value", () => {
		renderJsonCell();

		fireEvent.click(screen.getByRole("button", { name: /apply/i }));

		expect(getUpdate()).toBeNull();
	});

	it("records the parsed value when saving an edited value", async () => {
		renderJsonCell();

		fireEvent.change(await screen.findByLabelText("json editor"), {
			target: { value: '{"status": 404}' },
		});
		fireEvent.click(screen.getByRole("button", { name: /apply/i }));

		expect(getUpdate()?.newValue).toEqual({ status: 404 });
	});

	it("blocks saving invalid JSON and explains why", async () => {
		renderJsonCell();

		fireEvent.change(await screen.findByLabelText("json editor"), {
			target: { value: "{oops" },
		});

		const saveButton = screen.getByRole("button", { name: /apply/i });
		expect(saveButton).toBeDisabled();
		expect(screen.getByText(/JSON/i)).toBeInTheDocument();

		fireEvent.click(saveButton);
		expect(getUpdate()).toBeNull();
	});

	it("keeps a stored text that is not JSON as that text instead of replacing it", async () => {
		renderJsonCell("not json");

		expect(await screen.findByLabelText("json editor")).toHaveValue('"not json"');

		fireEvent.click(screen.getByRole("button", { name: /apply/i }));
		expect(getUpdate()).toBeNull();
	});

	// node-postgres parses the jsonb string "hello" to hello; copy and read-only cells show hello.
	it("shows a JSON string as the other cells do, without quotes", () => {
		renderJsonCell("hello");

		expect(screen.getByText("hello")).toBeInTheDocument();
	});
});
