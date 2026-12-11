import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../tests/api";
import { connectTo } from "../../../tests/connection";
import { SidebarContentTablesList } from "./sidebar-content-tables-list";

/*
 * Failure modes:
 * - The list filters by a schema the database no longer has, showing no tables and no dropdown
 *   to pick another schema.
 * - Choosing a schema does not narrow the list to its tables.
 */

const renderList = (
	tables: { schemaName: string; tableName: string }[],
	searchParams: Record<string, string>,
) => {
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

	const rootRoute = createRootRoute({ component: SidebarContentTablesList });
	const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory() });

	render(
		<NuqsTestingAdapter searchParams={searchParams}>
			<QueryClientProvider client={new QueryClient()}>
				<RouterProvider router={router} />
			</QueryClientProvider>
		</NuqsTestingAdapter>,
	);
};

describe("SidebarContentTablesList", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	it("lists every table when the chosen schema is not in this database", async () => {
		renderList([{ schemaName: "public", tableName: "orders" }], { schema: "sales" });

		expect(await screen.findByText("orders")).toBeInTheDocument();
	});

	it("lists only the chosen schema's tables", async () => {
		renderList(
			[
				{ schemaName: "public", tableName: "orders" },
				{ schemaName: "sales", tableName: "invoices" },
			],
			{ schema: "sales" },
		);

		expect(await screen.findByText("invoices")).toBeInTheDocument();
		expect(screen.queryByText("orders")).not.toBeInTheDocument();
		expect(screen.getByRole("combobox")).toHaveTextContent("sales");
	});
});
