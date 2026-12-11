import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import { beforeEach, describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../tests/api";
import { connectTo } from "../../../tests/connection";
import { SidebarContentTablesList } from "./sidebar-content-tables-list";

/*
 * Failure modes:
 * - Choosing a schema does not narrow the list to its tables.
 * - Opening a table from the list empties the search box and resets the schema dropdown.
 */

/** The sidebar beside a table route, on the browser history and nuqs adapter the app uses. */
const renderList = (tables: { schemaName: string; tableName: string }[]) => {
	fakeServer(
		{
			"GET /connections": {
				data: {
					data: {
						connections: [],
						active: {
							id: null,
							connectionId: "test-connection",
							dbType: "pg",
							readOnly: false,
						},
					},
				},
			},
		},
		rootApi,
	);
	fakeServer({
		"GET /tables": { data: { data: tables.map((table) => ({ ...table, rowCount: 1 })) } },
	});

	const rootRoute = createRootRoute({
		component: () => (
			<NuqsAdapter>
				<SidebarContentTablesList />
				<Outlet />
			</NuqsAdapter>
		),
	});

	const tableRoute = createRoute({ getParentRoute: () => rootRoute, path: "/table/$table" });
	window.history.replaceState(null, "", "/table/customers");
	const router = createRouter({ routeTree: rootRoute.addChildren([tableRoute]) });

	render(
		<QueryClientProvider client={new QueryClient()}>
			<TooltipProvider>
				<RouterProvider router={router} />
			</TooltipProvider>
		</QueryClientProvider>,
	);

	return router;
};

const chooseSchema = async (user: ReturnType<typeof userEvent.setup>, schema: string) => {
	await user.click(await screen.findByRole("combobox"));
	await user.click(await screen.findByRole("option", { name: schema }));
};

describe("SidebarContentTablesList", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	it("lists only the chosen schema's tables", async () => {
		renderList([
			{ schemaName: "public", tableName: "orders" },
			{ schemaName: "sales", tableName: "invoices" },
		]);

		await chooseSchema(userEvent.setup(), "sales");

		expect(await screen.findByText("invoices")).toBeInTheDocument();
		expect(screen.queryByText("orders")).not.toBeInTheDocument();
	});

	// The filters lived in the URL, and a table link replaces the whole search.
	it("keeps the search and the chosen schema when a table opens", async () => {
		const router = renderList([
			{ schemaName: "public", tableName: "customers" },
			{ schemaName: "sales", tableName: "invoices" },
			{ schemaName: "sales", tableName: "invoice_lines" },
		]);

		const user = userEvent.setup();
		await chooseSchema(user, "sales");
		await user.type(screen.getByPlaceholderText("Search tables"), "invoice ");
		await user.click(await screen.findByRole("link", { name: "invoices" }));

		await waitFor(() => expect(router.state.location.pathname).toBe("/table/invoices"));
		expect(screen.getByPlaceholderText("Search tables")).toHaveValue("invoice ");
		expect(screen.getByRole("combobox")).toHaveTextContent("sales");
	});
});
