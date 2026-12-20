import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQueriesStore } from "@/features/saved-queries";
import type { SchemaGraphTable } from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { column } from "../../../tests/column";
import { connectTo } from "../../../tests/connection";
import { SidebarContentQueriesList } from "./sidebar-content-queries-list";

/*
 * Failure modes:
 * - The runner sidebar has no way to show the tables, so checking a column means leaving the
 *   runner and losing its place.
 * - Expanding one table shows another table's columns, or every table's.
 * - Clicking a column copies something other than its bare name (a `table.column` path, the type).
 * - Key-value engines, which have no tables or columns, get a Tables view.
 * - With no saved queries, the runner opens on two empty lists and hides the tables.
 * - With saved queries, the runner opens on the tables and hides them.
 */

// The saved-queries list needs the router; its own content is not under test here.
vi.mock("@/features/saved-queries", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/features/saved-queries")>()),
	SavedQueriesSidebar: () => <p>Saved queries</p>,
}));

const table = (tableName: string, columns: string[]): SchemaGraphTable => ({
	tableName,
	schemaName: undefined,
	rowCount: 0,
	columns: columns.map((columnName) => column(columnName)),
});

const renderSidebar = () => {
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
	client.setQueryData(tableKeys.graph("shop"), {
		data: { data: [table("customers", ["id", "email"]), table("orders", ["total_cents"])] },
	});

	return render(
		<QueryClientProvider client={client}>
			<SidebarContentQueriesList />
		</QueryClientProvider>,
	);
};

const writeText = vi.fn(() => Promise.resolve());

describe("SidebarContentQueriesList", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		connectTo("sqlite");
		useQueriesStore.setState({ queries: [], folders: [] });
		writeText.mockClear();
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText },
		});
	});

	it("opens on the tables while nothing is saved, and on the saved queries after", () => {
		const empty = renderSidebar();
		expect(screen.getByRole("radio", { name: "Tables" })).toBeChecked();
		expect(screen.getByRole("button", { name: "customers" })).toBeInTheDocument();
		expect(screen.queryByText("Saved queries")).not.toBeInTheDocument();
		empty.unmount();

		useQueriesStore.getState().addQuery("SELECT 1");
		renderSidebar();

		expect(screen.getByRole("radio", { name: "Queries" })).toBeChecked();
		expect(screen.getByText("Saved queries")).toBeInTheDocument();
	});

	it("switches to the tables, expands one, and copies a column name", async () => {
		useQueriesStore.getState().addQuery("SELECT 1");
		renderSidebar();
		expect(screen.getByText("Saved queries")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("radio", { name: "Tables" }));
		expect(screen.queryByText("Saved queries")).not.toBeInTheDocument();
		expect(screen.queryByText("email")).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "customers" }));
		expect(screen.getByText("email")).toBeInTheDocument();
		expect(screen.queryByText("total_cents")).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: /^email/ }));
		await waitFor(() => expect(writeText).toHaveBeenCalledWith("email"));
	});

	it("offers no Tables view on a key-value engine", () => {
		connectTo("redis");
		renderSidebar();

		expect(screen.getByText("Saved queries")).toBeInTheDocument();
		expect(screen.queryByRole("radio", { name: "Tables" })).not.toBeInTheDocument();
	});
});
