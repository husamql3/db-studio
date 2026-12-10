import type { TableInfoSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { SidebarListTables } from "./sidebar-list-tables";
import { SidebarSearchTables } from "./sidebar-search-tables";

/*
 * Failure modes:
 * - `/` advertised on the search does nothing (the hotkey matched `event.code`, "Slash").
 * - `/` typed into another field or the SQL editor jumps to the search instead of being typed.
 * - After filtering, reaching the table still needs the mouse: Enter, ArrowDown and Escape do
 *   nothing in the search.
 */

// Its query refetches over the network on mount; only the read-only flag matters here.
vi.mock("@/features/connections", () => ({
	READ_ONLY_REASON: "",
	useIsReadOnlyConnection: () => false,
}));

const tables: TableInfoSchemaType[] = [
	{ tableName: "daily_summaries", schemaName: "public", rowCount: 2 },
	{ tableName: "contributions", schemaName: "public", rowCount: 3 },
	{ tableName: "contributors", schemaName: "public", rowCount: 3 },
];

const renderSidebar = () => {
	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
	client.setQueryData(tableKeys.list("shop"), { data: { data: tables } });

	const rootRoute = createRootRoute({
		component: () => (
			<NuqsTestingAdapter hasMemory>
				<input aria-label="Notes" />
				<div className="monaco-editor">
					<button type="button">SQL editor</button>
				</div>
				<SidebarSearchTables />
				<SidebarListTables />
				<Outlet />
			</NuqsTestingAdapter>
		),
	});

	const tableRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/table/$table",
	});

	const router = createRouter({
		routeTree: rootRoute.addChildren([tableRoute]),
		history: createMemoryHistory({ initialEntries: ["/table/daily_summaries"] }),
	});

	render(
		<QueryClientProvider client={client}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return router;
};

describe("SidebarSearchTables", () => {
	it("focuses the search on `/` without typing it", async () => {
		const user = userEvent.setup();
		renderSidebar();
		const search = await screen.findByPlaceholderText("Search tables");

		await user.keyboard("/");

		expect(search).toHaveFocus();
		expect(search).toHaveValue("");
	});

	it("leaves `/` to the field or editor that has focus", async () => {
		const user = userEvent.setup();
		renderSidebar();
		const search = await screen.findByPlaceholderText("Search tables");

		const notes = screen.getByLabelText("Notes");
		await user.click(notes);
		await user.keyboard("a/b");
		expect(notes).toHaveValue("a/b");
		expect(notes).toHaveFocus();

		const editor = screen.getByRole("button", { name: "SQL editor" });
		act(() => editor.focus());
		await user.keyboard("/");
		expect(editor).toHaveFocus();
		expect(search).not.toHaveFocus();
	});

	it("opens the first matching table on Enter", async () => {
		const user = userEvent.setup();
		const router = renderSidebar();
		await screen.findByPlaceholderText("Search tables");

		await user.keyboard("/contributors{Enter}");

		await waitFor(() => expect(router.state.location.pathname).toBe("/table/contributors"));
	});

	it("moves into the matches on ArrowDown and back up to the search", async () => {
		const user = userEvent.setup();
		renderSidebar();
		const search = await screen.findByPlaceholderText("Search tables");

		await user.keyboard("/contri{ArrowDown}");
		expect(screen.getByRole("link", { name: "contributions" })).toHaveFocus();

		await user.keyboard("{ArrowDown}");
		expect(screen.getByRole("link", { name: "contributors" })).toHaveFocus();

		await user.keyboard("{ArrowUp}{ArrowUp}");
		expect(search).toHaveFocus();
	});

	it("clears and leaves the search on Escape", async () => {
		const user = userEvent.setup();
		renderSidebar();
		const search = await screen.findByPlaceholderText("Search tables");

		await user.keyboard("/contributors");
		expect(screen.queryByRole("link", { name: "daily_summaries" })).not.toBeInTheDocument();

		await user.keyboard("{Escape}");

		expect(search).not.toHaveFocus();
		expect(search).toHaveValue("");
		expect(screen.getByRole("link", { name: "daily_summaries" })).toBeInTheDocument();
	});
});
