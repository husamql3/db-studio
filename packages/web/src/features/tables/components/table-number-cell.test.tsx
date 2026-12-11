import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { TableRecord } from "@/features/tables/table.types";
import { editScope, GridCell } from "../../../../tests/cell";
import { column } from "../../../../tests/column";
import { useUpdateCellStore } from "../stores/update-cell.store";

const numberCell = (row: TableRecord, isEditing = false, isNullable = true) => (
	<GridCell
		column={column("qty", { dataType: "number", dataTypeLabel: "int", isNullable })}
		row={row}
		isEditing={isEditing}
	/>
);

const staged = (row: TableRecord) =>
	useUpdateCellStore.getState().getUpdate(row, "qty", editScope)?.newValue;

describe("TableNumberCell", () => {
	beforeEach(() => {
		useUpdateCellStore.getState().clearUpdates();
	});

	it("shows a refetched value that changed on the server", () => {
		const { rerender } = render(numberCell({ id: 1, qty: 8 }));

		rerender(numberCell({ id: 1, qty: 42 }));

		expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();
	});

	it("keeps an unsaved edit when the row is refetched", () => {
		const { rerender } = render(numberCell({ id: 1, qty: 8 }, true));
		fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "15" } });

		rerender(numberCell({ id: 1, qty: 42 }, true));
		expect(screen.getByRole("spinbutton")).toHaveValue(15);

		fireEvent.blur(screen.getByRole("spinbutton"));
		rerender(numberCell({ id: 1, qty: 42 }));
		expect(screen.getByRole("button", { name: "15" })).toBeInTheDocument();
	});

	it("stages the typed digits of a big integer exactly", () => {
		const row = { id: 1, qty: "12345678901234567890" };
		render(numberCell(row, true));
		const input = screen.getByRole("spinbutton");

		fireEvent.change(input, { target: { value: "12345678901234567891" } });
		fireEvent.keyDown(input, { key: "Enter" });

		expect(staged(row)).toBe("12345678901234567891");
	});

	it("stages NULL when a nullable number is cleared", () => {
		const row = { id: 1, qty: 8 };
		render(numberCell(row, true));
		const input = screen.getByRole("spinbutton");

		fireEvent.change(input, { target: { value: "" } });
		fireEvent.keyDown(input, { key: "Enter" });

		expect(staged(row)).toBeNull();
	});

	it("keeps the value when a NOT NULL number is cleared", () => {
		const row = { id: 1, qty: 8 };
		render(numberCell(row, true, false));
		const input = screen.getByRole("spinbutton");

		fireEvent.change(input, { target: { value: "" } });
		fireEvent.keyDown(input, { key: "Enter" });

		expect(useUpdateCellStore.getState().getUpdate(row, "qty", editScope)).toBeNull();
	});
});
