import type { Cell, Table } from "@tanstack/react-table";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { TableRecord } from "@/features/tables/table.types";
import { column } from "../../../../tests/column";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { TableForeignKeyCell } from "./table-cell-variant";

const editScope = { id: "users", keyColumns: ["id"] };
const row = { id: 1, user_id: 7 };

const userId = column("user_id", {
	dataType: "number",
	dataTypeLabel: "int",
	isNullable: false,
	isForeignKey: true,
	referencedTable: "users",
	referencedColumn: "id",
});

const renderForeignKeyCell = (record: TableRecord = row, isEditing = true) => {
	const cell = {
		id: "1_user_id",
		getValue: () => record.user_id,
		row: { id: "1", original: record },
		column: { id: "user_id", columnDef: { meta: { column: userId } } },
	} as Cell<TableRecord, unknown>;

	const table = { options: { meta: { editScope } } } as Table<TableRecord>;

	render(
		<TableForeignKeyCell
			cell={cell}
			table={table}
			rowIndex={0}
			column={userId}
			isEditing={isEditing}
			isFocused
			isSelected={false}
		/>,
	);
};

const getUpdate = () => useUpdateCellStore.getState().getUpdate(row, "user_id", editScope);

describe("TableForeignKeyCell", () => {
	beforeEach(() => {
		useUpdateCellStore.getState().clearUpdates();
	});

	it("offers no empty string on a number column", async () => {
		renderForeignKeyCell();

		await screen.findByRole("textbox");

		expect(screen.queryByRole("button", { name: "Set empty string" })).toBeNull();
	});

	it("drops the typed value when Cancel is clicked", async () => {
		renderForeignKeyCell();

		await userEvent.type(await screen.findByRole("textbox"), "9");
		await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

		expect(getUpdate()).toBeNull();
	});

	it("stages the typed key as a number in a number column when Apply is clicked", async () => {
		renderForeignKeyCell();

		await userEvent.type(await screen.findByRole("textbox"), "9");
		await userEvent.click(screen.getByRole("button", { name: /apply/i }));

		expect(getUpdate()?.newValue).toBe(79);
	});

	it("shows an empty string as EMPTY, without a badge", () => {
		renderForeignKeyCell({ id: 1, user_id: "" }, false);

		expect(screen.getByText("EMPTY")).toBeTruthy();
		expect(screen.queryByText("users")).toBeNull();
	});
});
