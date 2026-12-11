/**
 * Live mode polls the open table every second. The sidebar's row counts come from the tables
 * list, which counts the rows of every table in the database. Failure modes:
 * - every poll also recounts every table, so a tab left in Live mode runs a COUNT per table
 *   per second against the user's database;
 * - the sidebar counts never refresh while Live mode runs, so they drift from the grid.
 */
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, expect, it, vi } from "vitest";
import { useTablesList } from "@/hooks/use-tables-list";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { renderAtPath } from "../../../../tests/router";
import { useLiveModeStore } from "../stores/live-mode.store";
import { TableTabContainer } from "./table-tab-container";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock("./header/table-header", () => ({ TableHeader: () => null }));

/** Stands in for the sidebar, the tables list's other reader. */
const SidebarCounts = () => {
	const { tablesList = [] } = useTablesList();

	return <p>{tablesList.map((t) => `${t.tableName}: ${t.rowCount}`).join(", ")}</p>;
};

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	useLiveModeStore.getState().reset();
});

it("refreshes the sidebar counts every 10 seconds in Live mode, not on every poll", async () => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
	useDatabaseStore.setState({ selectedDatabase: "app", dbType: "pg" });

	const sent = fakeServer({
		"GET /tables": { data: { data: [{ tableName: "audit_log", rowCount: 1 }] } },
		"GET /tables/audit_log/columns": {
			data: { data: [column("id", { dataType: "number", isPrimaryKey: true })] },
		},
		"GET /tables/audit_log/data": {
			data: {
				data: {
					data: [{ id: 1 }],
					meta: { total: 1, hasNextPage: false, hasPreviousPage: false },
				},
			},
		},
	});

	fakeServer({ "GET /connections": { data: { data: { connections: [] } } } }, rootApi);

	renderAtPath(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<NuqsTestingAdapter>
				<TooltipProvider>
					<SidebarCounts />
					<TableTabContainer tableName="audit_log" />
				</TooltipProvider>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
		"/table/audit_log",
	);
	expect(await screen.findByText("audit_log: 1")).toBeInTheDocument();

	const requests = (url: string) => sent.filter((request) => request.url === url).length;
	const countsBefore = requests("/tables");
	const pollsBefore = requests("/tables/audit_log/data");

	vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
	await act(async () => {
		useLiveModeStore.getState().setLive(true);
	});

	for (let second = 0; second < 15; second++) {
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1000);
		});
	}

	expect(requests("/tables/audit_log/data") - pollsBefore).toBeGreaterThanOrEqual(15);
	expect(requests("/tables") - countsBefore).toBe(2);
});
