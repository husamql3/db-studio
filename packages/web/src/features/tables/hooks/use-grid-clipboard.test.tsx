/**
 * Failure modes:
 * - a cell with a pending DEFAULT copies the marker's internal value instead of its text;
 * - pasting JSON equal to the cell's value (another spacing or key order) stages an edit that
 *   changes nothing, which Save then writes and Review lists.
 */
import type { ConnectionsStateSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api/client";
import { connectionKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { CELL_DEFAULT } from "@/utils/cell-codec";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { useGridClipboard } from "./use-grid-clipboard";
import { useTableModel } from "./use-table-model";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock(import("nuqs"), async (importOriginal) => ({
	...(await importOriginal()),
	useQueryState: () => [null, vi.fn()],
}));

const cols = [
	column("id", { dataType: "number", isPrimaryKey: true, isNullable: false }),
	column("note"),
	column("meta", { dataType: "json", dataTypeLabel: "jsonb" }),
];

const rows = [{ id: 1, note: "Ada", meta: { a: 1, b: [2] } }];

const connections: ConnectionsStateSchemaType = {
	connections: [],
	active: { id: null, dbType: "pg", connectionId: "tab", readOnly: false },
};

let queryClient: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => (
	<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

/** The grid of `rows` with the cell of `columnId` in row 0 focused. */
const focusedGrid = (columnId: string) => {
	const { result } = renderHook(
		() => {
			const { table } = useTableModel({
				tableName: "t",
				tableCols: cols,
				tableDataRows: rows,
			});

			return { table, clipboard: useGridClipboard(table) };
		},
		{ wrapper },
	);

	act(() => result.current.table.options.meta?.onCellClick?.(0, columnId));

	return result;
};

/** Fires a copy or paste carrying `text` on a grid cell; returns the clipboard's text after it. */
const fireClipboard = (
	{ onCopy, onPaste }: ReturnType<typeof useGridClipboard>,
	type: "copy" | "paste",
	text = "",
) => {
	const data = new Map([["text/plain", text]]);

	const clipboardData = {
		getData: (format: string) => data.get(format) ?? "",
		setData: (format: string, value: string) => data.set(format, value),
	};

	const { unmount } = render(
		<div
			role="gridcell"
			tabIndex={-1}
			data-slot="grid-cell-wrapper"
			onCopy={onCopy}
			onPaste={onPaste}
		/>,
	);

	act(() => {
		fireEvent[type](screen.getByRole("gridcell"), { clipboardData });
	});
	unmount();

	return data.get("text/plain");
};

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
	fakeServer({ "GET /connections": { data: { data: connections } } }, rootApi);
	queryClient = new QueryClient();
	queryClient.setQueryData(connectionKeys.state(), connections);
	useUpdateCellStore.getState().clearUpdates();
});

describe("useGridClipboard", () => {
	it("copies a cell with a pending DEFAULT as no text, like NULL", () => {
		const grid = focusedGrid("note");
		const { editScope } = grid.current.table.options.meta ?? {};

		act(() =>
			useUpdateCellStore.getState().setUpdate(rows[0], "note", CELL_DEFAULT, "Ada", editScope),
		);

		expect(fireClipboard(grid.current.clipboard, "copy")).toBe("note\n");
	});

	it("stages nothing when the pasted JSON equals the cell's value", () => {
		const grid = focusedGrid("meta");

		fireClipboard(grid.current.clipboard, "paste", '{ "b": [2], "a": 1 }');

		expect(useUpdateCellStore.getState().updates.size).toBe(0);
	});
});
