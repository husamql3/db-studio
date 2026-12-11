import type { ConnectionsStateSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { connectionKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { connectTo } from "../../../../tests/connection";
import { useRowDetailsStore } from "../stores/row-details.store";
import { TableTabContainer } from "./table-tab-container";

const connections: ConnectionsStateSchemaType = {
	connections: [],
	active: { id: null, dbType: "pg", connectionId: "tab", readOnly: false },
};

const rows = [
	{ id: 1, name: "Ada" },
	{ id: 2, name: "Bob" },
];

const referencedBy = {
	data: {
		data: {
			deletedCount: 0,
			fkViolation: true,
			relatedRecords: [
				{
					tableName: "orders",
					columnName: "user_id",
					constraintName: "fk",
					records: [{ id: 7 }],
				},
			],
		},
	},
};

const renderTable = () => {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	queryClient.setQueryData(connectionKeys.state(), connections);

	const rootRoute = createRootRoute({
		component: () => <TableTabContainer tableName="users" />,
	});

	render(
		<NuqsTestingAdapter>
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<RouterProvider
						router={createRouter({ routeTree: rootRoute, history: createMemoryHistory() })}
					/>
				</TooltipProvider>
			</QueryClientProvider>
		</NuqsTestingAdapter>,
	);
};

describe("TableTabContainer", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		connectTo("pg");
		fakeServer({ "GET /connections": { data: { data: connections } } }, rootApi);
		useOverlayStore.setState({ openOverlays: [] });
		useRowDetailsStore.getState().closeRowDetails();
	});

	// Row details only toasted "Other records reference..." and left no way to delete the row.
	it("offers a force delete when a row deleted from row details is referenced", async () => {
		const sent = fakeServer({
			"GET /tables/users/columns": {
				data: {
					data: [column("id", { dataType: "number", isPrimaryKey: true }), column("name")],
				},
			},
			"GET /tables/users/data": {
				data: {
					data: {
						data: rows,
						meta: {
							limit: 50,
							total: 2,
							hasNextPage: false,
							hasPreviousPage: false,
							nextCursor: null,
							prevCursor: null,
						},
					},
				},
			},
			"DELETE /records": referencedBy,
			"DELETE /records/force": {
				data: { data: { deletedCount: 2, fkViolation: false, relatedRecords: [] } },
			},
		});

		renderTable();
		// The grid shows its first page; the details sheet opens on its first row.
		await screen.findByRole("button", { name: "Add records to the table" });
		useRowDetailsStore.getState().request(0);

		const user = userEvent.setup();
		const sheet = await screen.findByRole("dialog", { name: "Row details" });
		await user.click(within(sheet).getByRole("button", { name: "Delete" }));
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }),
		);

		await user.click(await screen.findByRole("button", { name: "Force Delete All" }));

		await waitFor(() =>
			expect(sent.find((request) => request.url === "/records/force")?.body).toMatchObject({
				tableName: "users",
				primaryKeys: [{ columnName: "id", value: 1 }],
			}),
		);
	});
});
