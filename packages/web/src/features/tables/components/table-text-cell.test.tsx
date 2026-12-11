import type { Cell, Table } from "@tanstack/react-table";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { TableRecord } from "@/features/tables/table.types";
import { column } from "../../../../tests/column";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { TableTextCell } from "./table-cell-variant";

const editScope = { id: "users", keyColumns: ["id"] };
const row = { id: 1, name: "Ada", tags: ["a"] };

const renderTextCell = (col = column("name")) => {
	const cell = {
		id: `1_${col.columnName}`,
		getValue: () => row[col.columnName],
		row: { id: "1", original: row },
		column: { id: col.columnName, columnDef: { meta: { column: col } } },
	} as Cell<TableRecord, unknown>;

	const table = { options: { meta: { editScope } } } as Table<TableRecord>;

	render(
		<TableTextCell
			cell={cell}
			table={table}
			rowIndex={0}
			column={col}
			isEditing
			isFocused
			isSelected={false}
		/>,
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
		expect(store.getUpdate(row, "name", editScope)).toBeNull();
		expect(store.undo("global")).toBe(0);
		expect(useUpdateCellStore.getState().getUpdate(row, "name", editScope)).toBeNull();
	});

	it("stages an edited array column as an array, as the database takes it", async () => {
		renderTextCell(column("tags", { dataType: "array", dataTypeLabel: "array" }));

		const input = await screen.findByRole("textbox");
		await userEvent.clear(input);
		await userEvent.type(input, '[["a", "b"]{Enter}');

		expect(useUpdateCellStore.getState().getUpdate(row, "tags", editScope)?.newValue).toEqual([
			"a",
			"b",
		]);
	});
});
