import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../tests/api";
import { connectTo } from "../../tests/connection";
import { useTableData } from "./use-table-data";

/*
 * Failure modes:
 * - A page is requested with an empty `db` before a database is selected, then again once one is.
 */

const page = {
	tableName: "users",
	schemaName: undefined,
	cursor: null,
	direction: null,
	limit: null,
	sorts: [],
	filters: [],
};

const meta = {
	limit: 50,
	total: 0,
	hasNextPage: false,
	hasPreviousPage: false,
	nextCursor: null,
	prevCursor: null,
};

const renderTableData = () => {
	const sent = fakeServer({
		"GET /tables/users/data": { data: { data: { data: [], meta } } },
	});

	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	);

	const { result } = renderHook(() => useTableData(page), { wrapper });

	return { sent, result };
};

describe("useTableData", () => {
	beforeEach(() => {
		connectTo("pg");
	});

	it("waits for a database before requesting the page", async () => {
		useDatabaseStore.setState({ selectedDatabase: null });
		const { sent, result } = renderTableData();

		await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
		expect(sent).toEqual([]);

		act(() => useDatabaseStore.setState({ selectedDatabase: "shop" }));

		await waitFor(() => expect(result.current.tableData).toBeDefined());
		expect(sent.map(({ params }) => params.db)).toEqual(["shop"]);
	});
});
