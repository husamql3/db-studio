/**
 * A populated MongoDB collection opens in the document view, which must keep the table toolbar.
 * Failure modes:
 * - the document view mounts without the toolbar, so a populated collection offers no Refresh,
 *   no Filter and no Add Record while an empty one does;
 * - the toolbar mounts but Filter or Add Record does not open anything over the document view;
 * - the relational column picker shows, though the document view has no grid columns to manage.
 */
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { TableScreen } from "./table-screen";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

vi.mock("@/features/connections", () => ({
	READ_ONLY_REASON: "Read-only connection",
	useIsReadOnlyConnection: () => false,
	useConnections: () => ({ connections: [], active: { id: "c1", readOnly: false } }),
}));

const ORDERS = [
	{ _id: "6578a1f2c4e9b3a1d2f00001", orderNumber: "ORD-1001", status: "shipped" },
	{ _id: "6578a1f2c4e9b3a1d2f00002", orderNumber: "ORD-1002", status: "pending" },
];

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "mongodb" });
	useOverlayStore.setState({ openOverlays: [] });

	fakeServer({
		"GET /tables/orders/columns": {
			data: {
				data: [
					column("_id", { isPrimaryKey: true, isNullable: false }),
					column("orderNumber"),
					column("status"),
				],
			},
		},
		"GET /tables/orders/data": {
			data: {
				data: {
					data: ORDERS,
					meta: {
						limit: 50,
						total: ORDERS.length,
						hasNextPage: false,
						hasPreviousPage: false,
						nextCursor: null,
						prevCursor: null,
					},
				},
			},
		},
	});

	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	render(
		<NuqsTestingAdapter>
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<TableScreen tableName="orders" />
				</TooltipProvider>
			</QueryClientProvider>
		</NuqsTestingAdapter>,
	);
});

describe("TableScreen on a populated MongoDB collection", () => {
	it("shows the documents under a toolbar without the relational column picker", async () => {
		await screen.findByRole("list", { name: "orders documents" });

		expect(
			screen.getByRole("button", { name: "Refetch table data and columns" }),
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Filter table data" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Add records to the table" })).toBeEnabled();
		expect(screen.queryByRole("button", { name: "Manage columns" })).not.toBeInTheDocument();
	});

	it("opens the filter editor over the documents", async () => {
		const user = userEvent.setup();
		await screen.findByRole("list", { name: "orders documents" });

		await user.click(screen.getByRole("button", { name: "Filter table data" }));

		expect(await screen.findByLabelText("Filter value")).toBeInTheDocument();
	});

	it("opens the Add Record form from the toolbar", async () => {
		const user = userEvent.setup();
		await screen.findByRole("list", { name: "orders documents" });

		await user.click(screen.getByRole("button", { name: "Add records to the table" }));
		await user.click(await screen.findByRole("menuitem", { name: "Add Record" }));

		expect(
			await screen.findByText("Add a new record to the table: orders"),
		).toBeInTheDocument();
	});
});
