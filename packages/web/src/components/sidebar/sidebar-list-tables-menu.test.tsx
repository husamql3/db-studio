import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { TableActionDialogs } from "@/features/tables";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../tests/api";
import { connectTo } from "../../../tests/connection";
import { SidebarListTablesMenu } from "./sidebar-list-tables-menu";

/*
 * Failure modes:
 * - Deleting a table other rows reference fails without offering to delete those rows too, or
 *   deletes them without asking.
 * - A read-only connection offers to rename, edit or drop a table.
 * - Deleting the open table leaves the grid on a table that no longer exists, when the URL names
 *   it without a schema (the table builder's link after creating it).
 */

const renderMenu = (url = "/") => {
	const rootRoute = createRootRoute({
		component: () => (
			<>
				<SidebarListTablesMenu
					tableName="orders"
					schemaName="public"
				/>
				<TableActionDialogs />
			</>
		),
	});

	const tableRoute = createRoute({ getParentRoute: () => rootRoute, path: "/table/$table" });

	const router = createRouter({
		routeTree: rootRoute.addChildren([tableRoute]),
		history: createMemoryHistory({ initialEntries: [url] }),
	});

	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return router;
};

const openMenu = async () => {
	await userEvent.click(await screen.findByRole("button", { name: "Actions for orders" }));
};

describe("SidebarListTablesMenu", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		useOverlayStore.setState({ openOverlays: [] });
	});

	it("asks again before deleting a referenced table, then deletes the referencing rows too", async () => {
		const sent = fakeServer({
			"DELETE /tables/orders": ({ params }) =>
				params.cascade === "true"
					? { data: { data: { fkViolation: false, deletedCount: 2 } } }
					: {
							data: {
								data: {
									fkViolation: true,
									relatedRecords: [
										{ tableName: "order_items", columnName: "order_id", records: [{ id: 1 }] },
									],
								},
							},
						},
		});

		renderMenu();
		await openMenu();
		await userEvent.click(await screen.findByRole("menuitem", { name: "Delete table" }));
		await userEvent.click(await screen.findByRole("button", { name: "Delete Table" }));

		expect(await screen.findByText("order_items")).toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: "Force Delete All" }));

		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
		expect(sent.map(({ method, params }) => `${method} cascade=${params.cascade}`)).toEqual([
			"DELETE cascade=false",
			"DELETE cascade=true",
		]);
	});

	it("leaves the deleted table's page when the URL names it without a schema", async () => {
		fakeServer({
			"DELETE /tables/orders": { data: { data: { fkViolation: false, deletedCount: 0 } } },
		});

		const router = renderMenu("/table/orders");
		await openMenu();
		await userEvent.click(await screen.findByRole("menuitem", { name: "Delete table" }));
		await userEvent.click(await screen.findByRole("button", { name: "Delete Table" }));

		await waitFor(() => expect(router.state.location.pathname).toBe("/"));
	});

	it("offers no table changes on a read-only connection", async () => {
		connectTo("pg", true);
		renderMenu();
		await openMenu();

		for (const name of ["Rename table", "Edit table", "Delete table"]) {
			await waitFor(() =>
				expect(screen.getByRole("menuitem", { name })).toHaveAttribute(
					"aria-disabled",
					"true",
				),
			);
		}

		expect(screen.getByRole("menuitem", { name: "Copy table name" })).not.toHaveAttribute(
			"aria-disabled",
		);
	});
});
