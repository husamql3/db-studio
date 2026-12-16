/**
 * The grid can be entered and driven from the keyboard alone.
 * Failure modes:
 * - opening a table leaves focus on the page body, so arrows and Enter do nothing until a click;
 * - Tab never reaches a data cell because no cell is tabbable until one was clicked, while column
 *   resize handles, hover-only copy buttons and row-details buttons fill the Tab order;
 * - focusing the grid on open steals the caret from a search box that already has it;
 * - arrowing past the rendered rows unmounts the focused cell and drops focus to the body;
 * - `/` on the auto-focused cell starts editing it instead of reaching the table search.
 */
import type { ConnectionsStateSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { type ReactNode, useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TableRecord } from "@/features/tables/table.type";
import { useFocusOnSlash } from "@/hooks/use-focus-on-slash";
import { rootApi } from "@/shared/api/client";
import { connectionKeys, tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { column } from "../../../../tests/column";
import { useTableModel } from "../hooks/use-table-model";
import { TableContainer } from "./table-container";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock(import("nuqs"), async (importOriginal) => ({
	...(await importOriginal()),
	useQueryState: () => [null, vi.fn()],
}));

const cols = [column("id", { dataType: "number", isPrimaryKey: true }), column("page")];
const rows = Array.from({ length: 260 }, (_, i) => ({ id: i + 1, page: `/page/${i + 1}` }));

const Grid = ({ tableDataRows }: { tableDataRows: TableRecord[] }) => {
	const { table } = useTableModel({ tableName: "events", tableCols: cols, tableDataRows });

	return (
		<TableContainer
			table={table}
			tableName="events"
			pageKey="events"
		/>
	);
};

const SlashSearch = () => {
	const ref = useRef<HTMLInputElement>(null);
	useFocusOnSlash(ref);

	return (
		<input
			ref={ref}
			aria-label="Search tables"
		/>
	);
};

let wrapper: ({ children }: { children: ReactNode }) => ReactNode;

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "prod", dbType: "duckdb" });

	// Seeded and never stale, so nothing reaches for a server.
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	});

	queryClient.setQueryData(tableKeys.columns("events", "prod", undefined), cols);

	const state: ConnectionsStateSchemaType = {
		connections: [],
		active: { id: null, dbType: "duckdb", connectionId: "tab", readOnly: false },
		startupFailure: null,
	};

	queryClient.setQueryData(connectionKeys.state(), state);
	rootApi.defaults.adapter = async (config: InternalAxiosRequestConfig) =>
		({
			config,
			data: { data: state },
			headers: {},
			status: 200,
			statusText: "OK",
		}) satisfies AxiosResponse;
	wrapper = ({ children }) => (
		<QueryClientProvider client={queryClient}>
			<TooltipProvider>{children}</TooltipProvider>
		</QueryClientProvider>
	);

	// happy-dom has no layout: give the scroll container a 400px viewport over 260 rows, so the
	// virtualizer renders only the first rows, as a browser would.
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
	vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(36 + 260 * 33);
	vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(1200);
	// ...and scroll as a browser does, announcing it, which happy-dom does not.
	vi.spyOn(Element.prototype, "scrollTo").mockImplementation(function (
		this: Element,
		options?: ScrollToOptions,
	) {
		this.scrollTop = options?.top ?? this.scrollTop;
		this.scrollLeft = options?.left ?? this.scrollLeft;
		this.dispatchEvent(new Event("scroll"));
	});
});

/** The row index and text of the focused grid cell, or null when focus is elsewhere. */
const focusedCell = () => {
	const active = document.activeElement;

	if (active?.getAttribute("data-slot") !== "grid-cell-wrapper") return null;

	return { row: active.closest("tr")?.dataset.index, text: active.textContent };
};

describe("grid keyboard entry", () => {
	it("focuses the first data cell when a table opens, so arrows and Enter work without a click", async () => {
		const user = userEvent.setup();
		render(<Grid tableDataRows={rows.slice(0, 3)} />, { wrapper });

		await waitFor(() => expect(focusedCell()).toEqual({ row: "0", text: "1" }));

		await user.keyboard("{ArrowRight}");
		expect(focusedCell()).toEqual({ row: "0", text: "/page/1" });

		await user.keyboard("{Enter}");
		expect(document.querySelector("[data-editing]")).not.toBeNull();
	});

	it("keeps focus in a search box that has it, and Tab reaches the first data cell", async () => {
		const user = userEvent.setup();

		const { rerender } = render(
			<>
				<input aria-label="Search tables" />
				<Grid tableDataRows={[]} />
			</>,
			{ wrapper },
		);

		const search = screen.getByLabelText("Search tables");
		search.focus();
		rerender(
			<>
				<input aria-label="Search tables" />
				<Grid tableDataRows={rows.slice(0, 3)} />
			</>,
		);

		await waitFor(() => expect(document.querySelectorAll("tbody tr")).toHaveLength(3));
		expect(document.activeElement).toBe(search);

		const stops: string[] = [];

		for (let i = 0; i < 30 && !focusedCell(); i++) {
			await user.tab();
			const active = document.activeElement;
			stops.push(active?.getAttribute("aria-label") ?? active?.getAttribute("role") ?? "");
		}

		expect(focusedCell()).toEqual({ row: "0", text: "1" });
		expect(stops).not.toContain("separator");
		expect(stops).not.toContain("Copy");
		expect(stops).not.toContain("Open row details");
	});

	it("lets `/` on a focused cell reach the table search, while other keys still edit", async () => {
		const user = userEvent.setup();
		render(
			<>
				<SlashSearch />
				<Grid tableDataRows={rows.slice(0, 3)} />
			</>,
			{ wrapper },
		);
		await waitFor(() => expect(focusedCell()).toEqual({ row: "0", text: "1" }));

		await user.keyboard("/");
		expect(document.activeElement).toBe(screen.getByLabelText("Search tables"));
		expect(document.querySelector("[data-editing]")).toBeNull();

		screen.getByText("1").closest<HTMLElement>("[data-slot=grid-cell-wrapper]")?.focus();
		await user.keyboard("x");
		expect(document.querySelector("[data-editing]")).not.toBeNull();
	});

	it("brings focus into the grid when an arrow key is pressed with focus on the page", async () => {
		const user = userEvent.setup();
		render(<Grid tableDataRows={rows.slice(0, 3)} />, { wrapper });
		await waitFor(() => expect(document.querySelectorAll("tbody tr")).toHaveLength(3));

		screen.getByText("1").closest<HTMLElement>("[data-slot=grid-cell-wrapper]")?.blur();
		expect(document.activeElement).toBe(document.body);

		await user.keyboard("{ArrowDown}");
		expect(focusedCell()).toEqual({ row: "0", text: "1" });
	});
});

describe("grid keyboard scrolling", () => {
	it("scrolls rows past the rendered window into view and keeps the focused cell", async () => {
		const user = userEvent.setup();
		const { getByText } = render(<Grid tableDataRows={rows} />, { wrapper });

		await user.click(getByText("1", { selector: "[data-slot=grid-cell-wrapper] *" }));
		expect(focusedCell()).toEqual({ row: "0", text: "1" });
		expect(document.querySelector('tr[data-index="40"]')).toBeNull();

		for (let i = 0; i < 40; i++) await user.keyboard("{ArrowDown}");

		await waitFor(() => expect(focusedCell()).toEqual({ row: "40", text: "41" }));
	}, 20_000);
});
