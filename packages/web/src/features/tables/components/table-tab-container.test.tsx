/**
 * A page with no rows keeps the table's column headers above its empty state.
 * Failure modes:
 * - an empty table shows only the empty message, so the user cannot see which columns the
 *   table has (names, types, primary key) before adding the first record;
 * - a filter that matches nothing hides the headers the user was filtering on;
 * - a document collection, which may have no fields yet, gets a header row it cannot fill.
 */
import type { DatabaseTypeSchema } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { TableTabContainer } from "./table-tab-container";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

// The toolbar has its own concerns; these tests are about the grid below it.
vi.mock("./header/table-header", () => ({ TableHeader: () => null }));

const COLS = [
	column("id", { dataType: "number", dataTypeLabel: "int", isPrimaryKey: true }),
	column("action"),
	column("payload", { dataType: "json", dataTypeLabel: "jsonb" }),
];

const renderEmptyTab = (
	dbType: DatabaseTypeSchema,
	searchParams: Record<string, string> = {},
) => {
	useDatabaseStore.setState({ selectedDatabase: "app", dbType });

	fakeServer({
		"GET /tables/audit_log/columns": { data: { data: COLS } },
		"GET /tables/audit_log/data": {
			data: {
				data: { data: [], meta: { total: 0, hasNextPage: false, hasPreviousPage: false } },
			},
		},
	});

	fakeServer(
		{
			"GET /connections": {
				data: {
					data: {
						connections: [],
						active: { id: null, dbType, connectionId: "tab", readOnly: false },
					},
				},
			},
		},
		rootApi,
	);

	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

	render(
		<QueryClientProvider client={queryClient}>
			<NuqsTestingAdapter searchParams={searchParams}>
				<TooltipProvider>
					<TableTabContainer tableName="audit_log" />
				</TooltipProvider>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);
};

const expectColumnHeaders = () => {
	const id = screen.getByRole("button", { name: "id int" });
	expect(id.querySelector(".lucide-key")).not.toBeNull();
	expect(screen.getByRole("button", { name: "action text" })).toBeInTheDocument();
	expect(screen.getByRole("button", { name: "payload jsonb" })).toBeInTheDocument();
};

describe("TableTabContainer with no rows", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: null, dbType: null });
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
