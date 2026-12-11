/**
 * Failure modes:
 * - a cell's copy button copies the stored value while the cell shows an unsaved edit;
 * - a column whose name has a dot is read as a nested path, so its cells show nothing;
 * - the copy button copies a JSON column's stored text as is, while Ctrl+C copies the value.
 */
import type { ConnectionsStateSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api/client";
import { connectionKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { useTableModel } from "../hooks/use-table-model";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { TableBodyRow } from "./table-body-row";

const cols = [
	column("id", { dataType: "number", isPrimaryKey: true }),
	column("note"),
	column("order.total"),
	column("meta", { dataType: "json", dataTypeLabel: "json" }),
];

// MySQL returns a JSON column as its text.
const rows = [{ id: 1, note: "Ada", "order.total": "42", meta: '{"a": 1}' }];
const writeText = vi.fn(() => Promise.resolve());

const virtualItem = (index: number) => ({
	key: index,
	index,
	start: 0,
	end: 0,
	size: 0,
	lane: 0,
});

const Grid = () => {
	const { table } = useTableModel({
		tableName: "users",
		schemaName: undefined,
		tableCols: cols,
		tableDataRows: rows,
	});

	const row = table.getRowModel().rows[0];

	return (
		<table>
			<tbody>
				<TableBodyRow
					row={row}
					cells={row.getVisibleCells()}
					isSelected={row.getIsSelected()}
					columnSizing={table.getState().columnSizing}
					tableMeta={table.options.meta}
					virtualColumns={row.getVisibleCells().map((_, index) => virtualItem(index))}
					virtualPaddingLeft={undefined}
					virtualPaddingRight={undefined}
					virtualRow={virtualItem(0)}
					isMenuOpen={false}
				/>
			</tbody>
		</table>
	);
};

const connections: ConnectionsStateSchemaType = {
	connections: [],
	active: { id: null, dbType: "pg", connectionId: "tab", readOnly: false },
};

let queryClient: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => (
	<NuqsTestingAdapter>
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	</NuqsTestingAdapter>
);

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
	fakeServer({ "GET /connections": { data: { data: connections } } }, rootApi);
	queryClient = new QueryClient();
	queryClient.setQueryData(connectionKeys.state(), connections);
	useUpdateCellStore.getState().clearUpdates();
	writeText.mockClear();
	Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});

describe("TableBodyRow", () => {
	it("copies the unsaved edit a cell shows", async () => {
		const scope = { id: JSON.stringify(["shop", null, "users"]), keyColumns: ["id"] };
		useUpdateCellStore.getState().setUpdate(rows[0], "note", "Grace", "Ada", scope);
		render(<Grid />, { wrapper });

		const [, noteCopy] = screen.getAllByRole("button", { name: "Copy" });
		fireEvent.click(noteCopy);

		await waitFor(() => expect(writeText).toHaveBeenCalledWith("Grace"));
	});

	it("shows and copies a column whose name has a dot", async () => {
		render(<Grid />, { wrapper });

		expect(screen.getByText("42")).toBeInTheDocument();
		const [, , totalCopy] = screen.getAllByRole("button", { name: "Copy" });
		fireEvent.click(totalCopy);

		await waitFor(() => expect(writeText).toHaveBeenCalledWith("42"));
	});

	it("copies a JSON value stored as text the way Ctrl+C copies it", async () => {
		render(<Grid />, { wrapper });

		const copies = screen.getAllByRole("button", { name: "Copy" });
		fireEvent.click(copies[copies.length - 1]);

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('{"a":1}'));
	});
});
