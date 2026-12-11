import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { TableActionDialogs } from "@/features/tables";
import { rootApi } from "@/shared/api/client";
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
 */

const renderMenu = () => {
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

	const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory() });

	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
};

const answerConnections = (readOnly: boolean) =>
	fakeServer(
		{
			"GET /connections": {
				data: {
					data: {
						connections: [],
						active: { id: null, connectionId: "test-connection", dbType: "pg", readOnly },
					},
				},
			},
		},
		rootApi,
	);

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
		answerConnections(false);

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

	it("offers no table changes on a read-only connection", async () => {
		answerConnections(true);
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
