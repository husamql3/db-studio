/**
 * Filtering from the grid: F on a focused cell and "Filter by this value" in the row menu.
 * Failure modes:
 * - F starts editing the cell instead of opening the filter popup;
 * - the popup opens on the first column instead of the focused one, or the value input is not
 *   focused, so typing goes nowhere;
 * - the new row replaces the applied filters instead of joining them;
 * - "Filter by this value" filters another column or row than the one right-clicked, or keeps a
 *   stale filter on that column next to the new one.
 */
import type { ConnectionsStateSchemaType, FilterType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api/client";
import { connectionKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { column } from "../../../../tests/column";
import { useTableModel } from "../hooks/use-table-model";
import { GridFilterPopup } from "./header/grid-filter-popup";
import { TableContainer } from "./table-container";

const tableCols = [
	column("id", { dataType: "number", isPrimaryKey: true }),
	column("name"),
	column("city"),
];

const rows = [
	{ id: 1, name: "Ada", city: "London" },
	{ id: 2, name: "Grace", city: "New York" },
];

vi.mock("@/hooks/use-table-cols", () => ({ useTableCols: () => ({ tableCols }) }));

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

const Grid = () => {
	const { table } = useTableModel({ tableName: "people", tableCols, tableDataRows: rows });

	return (
		<>
			<GridFilterPopup tableName="people" />
			<TableContainer
				table={table}
				tableName="people"
				pageKey="people"
			/>
		</>
	);
};

/** Renders the grid over `filters` and returns the filters each URL update applies. */
const renderGrid = (filters: FilterType[] = []) => {
	const applied: FilterType[][] = [];

	const state: ConnectionsStateSchemaType = {
		connections: [],
		active: { id: null, dbType: "pg", connectionId: "tab", readOnly: false },
		startupFailure: null,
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

	render(
		<NuqsTestingAdapter
			searchParams={filters.length ? { filters: JSON.stringify(filters) } : {}}
			onUrlUpdate={(event: UrlUpdateEvent) =>
				applied.push(JSON.parse(event.searchParams.get("filters") ?? "[]"))
			}
		>
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<Grid />
				</TooltipProvider>
			</QueryClientProvider>
		</NuqsTestingAdapter>,
	);

	return { applied };
};

// happy-dom lays nothing out, so the grid's virtualizers would see an empty viewport.
const layout = Object.getOwnPropertyDescriptors(HTMLElement.prototype);

beforeAll(() => {
	Object.defineProperties(HTMLElement.prototype, {
		clientWidth: { configurable: true, get: () => 1280 },
		clientHeight: { configurable: true, get: () => 800 },
	});
});

afterAll(() => {
	Object.defineProperties(HTMLElement.prototype, {
		clientWidth: layout.clientWidth,
		clientHeight: layout.clientHeight,
	});
});

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "app", dbType: "pg" });
	useOverlayStore.getState().closeAllOverlays();
});

describe("grid quick filter", () => {
	it("opens the filter on the focused cell's column when F is pressed, ready for its value", async () => {
		const user = userEvent.setup();
		const { applied } = renderGrid([{ columnName: "name", operator: "=", value: "Ada" }]);

		await user.click(await screen.findByText("New York"));
		await user.keyboard("f");

		const values = await screen.findAllByLabelText("Filter value");
		// The popup's selects are the page's only comboboxes: each row's column, then operator.
		expect(screen.getAllByRole("combobox").map((box) => box.textContent)).toEqual([
			"name",
			"=",
			"city",
			"=",
		]);
		expect(values.at(-1)).toHaveFocus();
		expect(values.at(-1)).toHaveValue("");

		await user.keyboard("Oslo{Enter}");

		expect(applied.at(-1)).toEqual([
			{ columnName: "name", operator: "=", value: "Ada" },
			{ columnName: "city", operator: "=", value: "Oslo" },
		]);
	});

	it("filters by the right-clicked cell's exact value, replacing that column's filter", async () => {
		const user = userEvent.setup();

		const { applied } = renderGrid([
			{ columnName: "city", operator: "like", value: "%o%" },
			{ columnName: "name", operator: "!=", value: "Linus" },
		]);

		fireEvent.contextMenu(await screen.findByText("New York"));
		await user.click(await screen.findByRole("menuitem", { name: "Filter by this value" }));

		expect(applied.at(-1)).toEqual([
			{ columnName: "name", operator: "!=", value: "Linus" },
			{ columnName: "city", operator: "=", value: "New York" },
		]);
	});
});
