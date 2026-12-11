import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { useConnections } from "@/features/connections";
import { useDatabasesList } from "@/hooks/use-databases-list";
import { getRateLimit, rootApi } from "@/shared/api";
import { chatKeys } from "@/shared/query/keys";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { useExecuteQuery } from "./use-execute-query";

/*
 * Failure modes:
 * - A query run refetches the hosted AI quota, which is the app's, not the connection's: one
 *   request to the hosted proxy per run.
 * - A query run refetches the connections list, which no query changes.
 * - A query run leaves the open connection's data (its databases) stale, though a query can
 *   create or drop a database.
 */

describe("running a query", () => {
	it("refreshes the open connection's data and leaves the AI quota and connections alone", async () => {
		connectTo("pg");
		fakeServer({ "POST /query": { data: { data: { columns: [], rows: [] } } } });

		const sent = fakeServer(
			{
				"GET /chat/limit": { data: { data: { remaining: 5 } } },
				"GET /connections": { data: { data: { connections: [], active: null } } },
				"GET /databases": { data: { data: { databases: [{ name: "shop" }] } } },
			},
			rootApi,
		);

		const queryClient = new QueryClient();

		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		);

		const { result } = renderHook(
			() => ({
				quota: useQuery({
					queryKey: chatKeys.rateLimit(),
					queryFn: async () => (await getRateLimit()).data.data,
				}),
				databases: useDatabasesList(),
				connections: useConnections(),
				run: useExecuteQuery(),
			}),
			{ wrapper },
		);

		await waitFor(() => expect(result.current.quota.isSuccess).toBe(true));
		await waitFor(() => expect(result.current.databases.databases).toBeDefined());
		await waitFor(() => expect(result.current.connections.isLoading).toBe(false));
		const count = (url: string) => sent.filter((request) => request.url === url).length;

		await act(() => result.current.run.mutateAsync("UPDATE t SET a = 1"));

		await waitFor(() => expect(count("/databases")).toBe(2));
		expect(count("/chat/limit")).toBe(1);
		expect(count("/connections")).toBe(1);
	});
});
