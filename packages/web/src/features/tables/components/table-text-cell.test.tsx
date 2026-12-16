import type { Cell, Table } from "@tanstack/react-table";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { EditingCell, TableRecord } from "@/features/tables/table.type";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { TableTextCell } from "./table-cell-variant";

const row = { id: 1, name: "Ada" };

const renderTextCell = () => {
	const cell = {
		id: "1_name",
		getValue: () => row.name,
		row: { id: "1", original: row },
		column: { id: "name", columnDef: { meta: {} } },
	} as Cell<TableRecord, unknown>;

	const table = { options: { meta: {} } } as Table<TableRecord>;

	render(
		<TableTextCell
			cell={cell}
			table={table}
			rowIndex={0}
			columnId="name"
			isEditing
			isFocused
			isSelected={false}
		/>,
	);
};

/** A focused, closed text cell that opens its editor the way the grid does: on a key or Enter. */
const FocusedTextCell = ({ customer }: { customer: TableRecord }) => {
	const [editing, setEditing] = useState<EditingCell | null>(null);

	const cell = {
		id: "1_name",
		getValue: () => customer.name,
		row: { id: "1", original: customer },
		column: { id: "name", columnDef: { meta: {} } },
	} as Cell<TableRecord, unknown>;

	const table = {
		options: {
			meta: {
				editingCell: editing,
				onCellEditingStart: (rowIndex: number, columnId: string, initialText?: string) =>
					setEditing({ rowIndex, columnId, initialText }),
				onCellEditingStop: () => setEditing(null),
			},
		},
	} as Table<TableRecord>;

	return (
		<TableTextCell
			cell={cell}
			table={table}
			rowIndex={0}
			columnId="name"
			isEditing={editing !== null}
			isFocused
			isSelected={false}
		/>
	);
};

describe("TableTextCell", () => {
	beforeEach(() => {
		useUpdateCellStore.getState().clearUpdates();
	});

	it("leaves nothing to undo after Escape drops the typed text", async () => {
		renderTextCell();

		await userEvent.type(await screen.findByRole("textbox"), " Lovelace");
		await userEvent.keyboard("{Escape}");

		const store = useUpdateCellStore.getState();
		expect(store.getUpdate(row, "name")).toBeNull();
		expect(store.undo("global")).toBe(0);
		expect(useUpdateCellStore.getState().getUpdate(row, "name")).toBeNull();
	});

	it("replaces the text with what is typed on the focused cell", async () => {
		const customer = { id: 1, name: "Amara Okafor" };
		render(<FocusedTextCell customer={customer} />);

		await userEvent.keyboard("Ada{Enter}");

		expect(useUpdateCellStore.getState().getUpdate(customer, "name")?.newValue).toBe("Ada");
	});

	it("edits the existing text when Enter opens the editor", async () => {
		const customer = { id: 1, name: "Amara Okafor" };
		render(<FocusedTextCell customer={customer} />);

		await userEvent.keyboard("{Enter}");
		await userEvent.keyboard(" Jr{Enter}");

		expect(useUpdateCellStore.getState().getUpdate(customer, "name")?.newValue).toBe(
			"Amara Okafor Jr",
		);
	});
});
