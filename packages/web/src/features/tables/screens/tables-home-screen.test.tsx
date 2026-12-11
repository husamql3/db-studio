/**
 * `/` opens a table right away. Failure modes:
 * - coming back to a connection always opens its first table, not the one the user left off on;
 * - a remembered table that was dropped or renamed since sends the user to a missing table;
 * - the table remembered on one connection opens on another whose database has the same name.
 */
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
	useParams,
} from "@tanstack/react-router";
import { act, render, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { useLastTableStore } from "../stores/last-table.store";
import { TableScreen } from "./table-screen";
import { TablesHomeScreen } from "./tables-home-screen";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

const connection = vi.hoisted(() => ({ id: "c1" }));

vi.mock("@/features/connections", () => ({
	READ_ONLY_REASON: "Read-only connection",
	useIsReadOnlyConnection: () => false,
	useConnections: () => ({ connections: [], active: { id: connection.id, readOnly: false } }),
}));

const rows = { data: [], meta: { total: 0, hasNextPage: false, hasPreviousPage: false } };

beforeEach(() => {
	connection.id = "c1";
	useLastTableStore.setState({ lastTables: {} });
	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "sqlite" });

	fakeServer({
		"GET /tables": { data: { data: [{ tableName: "accounts" }, { tableName: "orders" }] } },
		"GET /tables/orders/columns": { data: { data: [column("id", { isPrimaryKey: true })] } },
		"GET /tables/orders/data": { data: { data: rows } },
		"GET /tables/accounts/columns": { data: { data: [column("id", { isPrimaryKey: true })] } },
		"GET /tables/accounts/data": { data: { data: rows } },
	});
});

const renderApp = (path: string) => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

	const rootRoute = createRootRoute({
		component: () => (
			<NuqsTestingAdapter>
				<QueryClientProvider client={queryClient}>
					<TooltipProvider>
						<Outlet />
					</TooltipProvider>
				</QueryClientProvider>
			</NuqsTestingAdapter>
		),
	});

	const homeRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/",
		component: TablesHomeScreen,
	});

	const tableRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/table/$table",
		component: function Table() {
			const { table } = useParams({ strict: false });

			return <TableScreen tableName={table ?? ""} />;
		},
	});

	const router = createRouter({
		routeTree: rootRoute.addChildren([homeRoute, tableRoute]),
		history: createMemoryHistory({ initialEntries: [path] }),
	});

	render(<RouterProvider router={router} />);

	return router;
};

it("reopens the table the user last opened on this connection", async () => {
	const router = renderApp("/table/orders");
	await waitFor(() => expect(useLastTableStore.getState().lastTables).not.toEqual({}));

	await act(() => router.navigate({ to: "/" }));

	await waitFor(() => expect(router.state.location.pathname).toBe("/table/orders"));
});

it("opens the first table when the remembered one is gone", async () => {
	useLastTableStore.setState({ lastTables: { "c1:shop": "dropped_table" } });

	const router = renderApp("/");

	await waitFor(() => expect(router.state.location.pathname).toBe("/table/accounts"));
});

it("does not carry the remembered table over to another connection", async () => {
	useLastTableStore.setState({ lastTables: { "c1:shop": "orders" } });
	connection.id = "c2";

	const router = renderApp("/");

	await waitFor(() => expect(router.state.location.pathname).toBe("/table/accounts"));
});
