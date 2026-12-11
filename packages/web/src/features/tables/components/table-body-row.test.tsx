/**
 * Failure mode: a cell's copy button copies the stored value while the cell shows an unsaved
 * edit.
 */
import type { ConnectionsStateSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock(import("nuqs"), async (importOriginal) => ({
	...(await importOriginal()),
	useQueryState: () => [null, vi.fn()],
}));

const cols = [column("id", { dataType: "number", isPrimaryKey: true }), column("note")];
const rows = [{ id: 1, note: "Ada" }];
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
		tableCols: cols,
		tableDataRows: rows,
	});

	const row = table.getRowModel().rows[0];

	return (
		<table>
			<tbody>
				<TableBodyRow
					row={row}
					tableState={table.getState()}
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
	<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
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
});
