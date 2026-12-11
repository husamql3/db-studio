import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SchemaGraphTable } from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { connectTo } from "../../../tests/connection";
import { SidebarContentQueriesList } from "./sidebar-content-queries-list";

/*
 * Failure modes:
 * - The runner sidebar has no way to show the tables, so checking a column means leaving the
 *   runner and losing its place.
 * - Expanding one table shows another table's columns, or every table's.
 * - Clicking a column copies something other than its bare name (a `table.column` path, the type).
 * - Key-value engines, which have no tables or columns, get a Tables view.
 */

// The saved-queries list needs the router; its own content is not under test here.
vi.mock("./sidebar-search-queries-list", () => ({ SidebarSearchQueriesList: () => null }));

vi.mock("./sidebar-list-queries", () => ({ SidebarListQueries: () => <p>Saved queries</p> }));

const table = (tableName: string, columns: string[]): SchemaGraphTable => ({
	tableName,
	rowCount: 0,
	columns: columns.map(
		// SAFETY: the tree reads only a column's name and type label.
		(columnName) => ({ columnName, dataTypeLabel: "text" }) as ColumnInfoSchemaType,
	),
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
		writeText.mockClear();
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText },
		});
	});

	it("switches to the tables, expands one, and copies a column name", async () => {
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
