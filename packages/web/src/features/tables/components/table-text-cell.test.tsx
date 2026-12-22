import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { editScope, FocusedGridCell, GridCell } from "../../../../tests/cell";
import { column } from "../../../../tests/column";
import { useUpdateCellStore } from "../stores/update-cell.store";

const row = { id: 1, name: "Ada", tags: ["a"] };

const renderTextCell = (col = column("name")) =>
	render(
		<GridCell
			column={col}
			row={row}
		/>,
	);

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

	it("replaces the text with what is typed on the focused cell", async () => {
		const customer = { id: 1, name: "Amara Okafor" };
		render(
			<FocusedGridCell
				column={column("name")}
				row={customer}
			/>,
		);

		await userEvent.keyboard("Ada{Enter}");

		expect(
			useUpdateCellStore.getState().getUpdate(customer, "name", editScope)?.newValue,
		).toBe("Ada");
	});

	it("edits the existing text when Enter opens the editor", async () => {
		const customer = { id: 1, name: "Amara Okafor" };
		render(
			<FocusedGridCell
				column={column("name")}
				row={customer}
			/>,
		);

		await userEvent.keyboard("{Enter}");
		await userEvent.keyboard(" Jr{Enter}");

		expect(
			useUpdateCellStore.getState().getUpdate(customer, "name", editScope)?.newValue,
		).toBe("Amara Okafor Jr");
	});
});
