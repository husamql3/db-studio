/**
 * Grid edits are refused upfront when the server would refuse them on save.
 * Failure modes:
 * - a cell of a table with no primary key and no `id` column opens for editing, and the save
 *   later fails with 400 because no column identifies the row;
 * - a cell opens for editing on a read-only connection, and the save fails in the database;
 * - the guard over-reaches and a keyed table on a writable connection can no longer be edited;
 * - Add Record stays available on a read-only connection.
 */
import type { ConnectionsStateSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, screen } from "@testing-library/react";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api/client";
import { connectionKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { column } from "../../../../tests/column";
import { connectTo } from "../../../../tests/connection";
import { AddRecordMenu } from "../components/header/add-record-menu";
import { useTableModel } from "./use-table-model";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

let wrapper: ({ children }: { children: ReactNode }) => ReactNode;

const keyed = [column("id", { dataType: "number", isPrimaryKey: true }), column("name")];
const keyless = [column("actor"), column("action")];

/** Double-clicks row 0's `columnId`: whether its editor opened, and the reason it did not. */
const doubleClickOpensEditor = (tableCols: ReturnType<typeof column>[], columnId: string) => {
	const rows = [Object.fromEntries(tableCols.map((col) => [col.columnName, "x"]))];

	const { result } = renderHook(
		() => useTableModel({ tableName: "t", tableCols, tableDataRows: rows }),
		{ wrapper },
	);

	act(() => result.current.table.options.meta?.onCellDoubleClick?.(0, columnId));

	return {
		opened: result.current.isEditingCell,
		reason: result.current.table.options.meta?.editReason,
	};
};

/** One open DuckDB connection, cached and served the way the server answers `GET /connections`. */
const openConnection = (readOnly: boolean) => {
	const state: ConnectionsStateSchemaType = {
		connections: [],
		active: { id: null, dbType: "duckdb", connectionId: "tab", readOnly },
	};

	rootApi.defaults.adapter = async (config: InternalAxiosRequestConfig) =>
		({
			config,
			data: { data: state },
			headers: {},
			status: 200,
			statusText: "OK",
		}) satisfies AxiosResponse;

	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	queryClient.setQueryData(connectionKeys.state(), state);
	wrapper = ({ children }) => (
		<NuqsTestingAdapter>
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		</NuqsTestingAdapter>
	);
};

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "prod" });
	connectTo("duckdb");
	openConnection(false);
});

describe("grid editing guards", () => {
	it("opens a cell of a keyed table on a writable connection", () => {
		expect(doubleClickOpensEditor(keyed, "name")).toEqual({
			opened: true,
			reason: undefined,
		});
	});

	it("keeps cells of a table without a primary key or id column closed, and says why", () => {
		expect(doubleClickOpensEditor(keyless, "action")).toEqual({
			opened: false,
			reason: "Editing requires a primary key column",
		});
	});

	it("keeps cells closed on a read-only connection, and says why", () => {
		openConnection(true);

		expect(doubleClickOpensEditor(keyed, "name")).toEqual({
			opened: false,
			reason: "This connection is read-only",
		});
	});
});

describe("AddRecordMenu", () => {
	it("is disabled on a read-only connection", () => {
		openConnection(true);
		render(<AddRecordMenu />, { wrapper });

		expect(screen.getByRole("button", { name: "Add records to the table" })).toBeDisabled();
	});

	it("is enabled on a writable connection", () => {
		render(<AddRecordMenu />, { wrapper });

		expect(screen.getByRole("button", { name: "Add records to the table" })).toBeEnabled();
	});
});

describe("row selector column", () => {
	it("stays apart from a table column named select", () => {
		const { result } = renderHook(
			() =>
				useTableModel({
					tableName: "t",
					tableCols: [column("select"), column("note")],
					tableDataRows: [{ select: "a", note: "b" }],
				}),
			{ wrapper },
		);

		act(() => result.current.table.setColumnSizing({ select: 300 }));

		const [selector, select] = result.current.table.getVisibleLeafColumns();
		const cells = result.current.table.getRowModel().rows[0].getVisibleCells();

		// The row renders its cells keyed by these ids.
		expect(new Set(cells.map((cell) => cell.id)).size).toBe(3);
		expect(select.getSize()).toBe(300);
		// The width the row and header draw it at, which the column virtualizer adds up.
		expect(selector.getSize()).toBe(64);
	});
});
