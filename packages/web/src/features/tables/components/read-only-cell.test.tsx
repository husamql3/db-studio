import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { connectTo } from "../../../../tests/connection";
import { giveElementsAViewport } from "../../../../tests/viewport";
import { TableTabContainer } from "./table-tab-container";

/*
 * Failure modes:
 * - A read-only cell of a JSON column the engine sends as text shows the text as sent, while
 *   Copy copies the parsed JSON's text, and a writable cell of the same column shows that.
 */

describe("a read-only grid cell", () => {
	beforeEach(() => {
		connectTo("pg", true);
		giveElementsAViewport();
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	it("shows the text its copy button copies", async () => {
		fakeServer({
			"GET /tables/events/columns": {
				data: {
					data: [
						column("id", { dataType: "number", dataTypeLabel: "int", isPrimaryKey: true }),
						column("payload", { dataType: "json", dataTypeLabel: "json" }),
					],
				},
			},
			"GET /tables/events/data": {
				data: {
					data: {
						data: [{ id: 1, payload: '{"a": 1}' }],
						meta: { total: 1, nextCursor: null, prevCursor: null },
					},
				},
			},
		});

		const router = createRouter({
			routeTree: createRootRoute({
				component: () => <TableTabContainer tableName="events" />,
			}),
			history: createMemoryHistory(),
		});

		render(
			<NuqsTestingAdapter>
				<QueryClientProvider client={new QueryClient()}>
					<TooltipProvider>
						<RouterProvider router={router} />
					</TooltipProvider>
				</QueryClientProvider>
			</NuqsTestingAdapter>,
		);

		expect(await screen.findByText('{"a":1}')).toBeInTheDocument();
		expect(screen.queryByText('{"a": 1}')).not.toBeInTheDocument();
	});
});
