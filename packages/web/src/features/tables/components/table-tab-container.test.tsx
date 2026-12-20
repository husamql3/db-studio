import type { DatabaseTypeSchema } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { connectTo } from "../../../../tests/connection";
import { useRowDetailsStore } from "../stores/row-details.store";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { TableTabContainer } from "./table-tab-container";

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

/** A table (`users` unless named) at `/`, beside another page at `/logs`; returns the router. */
const renderTable = (
	dbType: DatabaseTypeSchema = "pg",
	{
		tableName = "users",
		searchParams = {},
	}: { tableName?: string; searchParams?: Record<string, string> } = {},
) => {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	connectTo(dbType);

	const rootRoute = createRootRoute({ component: Outlet });

	const routeTree = rootRoute.addChildren([
		createRoute({
			getParentRoute: () => rootRoute,
			path: "/",
			component: () => (
				<TableTabContainer
					tableName={tableName}
					schemaName={undefined}
				/>
			),
		}),
		createRoute({
			getParentRoute: () => rootRoute,
			path: "/logs",
			component: () => <p>Other page</p>,
		}),
	]);

	const router = createRouter({ routeTree, history: createMemoryHistory() });

	render(
		<NuqsTestingAdapter searchParams={searchParams}>
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<RouterProvider router={router} />
				</TooltipProvider>
			</QueryClientProvider>
		</NuqsTestingAdapter>,
	);

	return router;
};

describe("TableTabContainer", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		useOverlayStore.setState({ openOverlays: [] });
		useRowDetailsStore.getState().closeRowDetails();
		useUpdateCellStore.getState().clearUpdates();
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

	// The document view had no toolbar, so a MongoDB collection lost Filter, Add record and
	// Refresh as soon as its documents loaded.
	it("keeps the toolbar above a collection's documents", async () => {
		fakeServer({
			"GET /tables/users/columns": {
				data: { data: [column("_id", { isPrimaryKey: true }), column("name")] },
			},
			"GET /tables/users/data": {
				data: {
					data: {
						data: [{ _id: "a1", name: "Ada" }],
						meta: {
							limit: 50,
							total: 1,
							hasNextPage: false,
							hasPreviousPage: false,
							nextCursor: null,
							prevCursor: null,
						},
					},
				},
			},
		});

		renderTable("mongodb");

		await screen.findByRole("list", { name: "users documents" });
		expect(screen.getByRole("button", { name: "Filter table data" })).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Add records to the table" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Refetch table data and columns" }),
		).toBeInTheDocument();
	});

	// The guard was mounted with the grid only, so staged edits behind a filter that matched no
	// row were dropped without a word.
	it("asks before leaving a table with staged edits while its page shows no rows", async () => {
		fakeServer({
			"GET /tables/users/columns": {
				data: {
					data: [column("id", { dataType: "number", isPrimaryKey: true }), column("name")],
				},
			},
			"GET /tables/users/data": {
				data: {
					data: {
						data: [],
						meta: {
							limit: 50,
							total: 0,
							hasNextPage: false,
							hasPreviousPage: false,
							nextCursor: null,
							prevCursor: null,
						},
					},
				},
			},
		});

		useUpdateCellStore.getState().setUpdate({ id: 1, name: "Ada" }, "name", "Grace", "Ada", {
			id: JSON.stringify(["shop", null, "users"]),
			keyColumns: ["id"],
		});

		const router = renderTable();
		await screen.findByText(/no rows/i);

		act(() => {
			void router.navigate({ to: "/logs" });
		});

		expect(await screen.findByRole("alertdialog")).toHaveTextContent(
			"Discard unsaved changes?",
		);
		expect(screen.queryByText("Other page")).not.toBeInTheDocument();
	});
});

/**
 * A page with no rows keeps the table's column headers above its empty state.
 * Failure modes:
 * - an empty table shows only the empty message, so the user cannot see which columns the
 *   table has (names, types, primary key) before adding the first record;
 * - a filter that matches nothing hides the headers the user was filtering on;
 * - a document collection, which may have no fields yet, gets a header row it cannot fill.
 */
const COLS = [
	column("id", { dataType: "number", dataTypeLabel: "int", isPrimaryKey: true }),
	column("action"),
	column("payload", { dataType: "json", dataTypeLabel: "jsonb" }),
];

/** `audit_log` with no rows, at the grid's URL state `searchParams`. */
const renderEmptyTab = (
	dbType: DatabaseTypeSchema,
	searchParams: Record<string, string> = {},
) => {
	fakeServer({
		"GET /tables/audit_log/columns": { data: { data: COLS } },
		"GET /tables/audit_log/data": {
			data: {
				data: { data: [], meta: { total: 0, hasNextPage: false, hasPreviousPage: false } },
			},
		},
	});

	renderTable(dbType, { tableName: "audit_log", searchParams });
};

const expectColumnHeaders = () => {
	const id = screen.getByRole("button", { name: "id int" });
	expect(id.querySelector(".lucide-key")).not.toBeNull();
	expect(screen.getByRole("button", { name: "action text" })).toBeInTheDocument();
	expect(screen.getByRole("button", { name: "payload jsonb" })).toBeInTheDocument();
};

describe("TableTabContainer with no rows", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "app" });
		// happy-dom lays nothing out, and the grid virtualizes its columns to the visible width.
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("keeps the column headers above the empty table's message", async () => {
		renderEmptyTab("pg");

		expect(await screen.findByText('No rows in "audit_log"')).toBeInTheDocument();
		expectColumnHeaders();
		expect(within(screen.getByRole("table")).queryAllByRole("row")).toHaveLength(1);
	});

	it("keeps the column headers when the filters match no row", async () => {
		renderEmptyTab("pg", {
			filters: JSON.stringify([{ columnName: "action", operator: "=", value: "nope" }]),
		});

		expect(await screen.findByText("No rows match the current filters")).toBeInTheDocument();
		expectColumnHeaders();
	});

	it("shows no header row for an empty document collection", async () => {
		renderEmptyTab("mongodb");

		expect(await screen.findByText('No rows in "audit_log"')).toBeInTheDocument();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();
	});
});
