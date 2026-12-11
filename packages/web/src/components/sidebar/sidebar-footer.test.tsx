import { Toaster } from "@db-studio/ui/sonner";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../tests/api";
import { connectTo } from "../../../tests/connection";
import { SidebarFooter } from "./sidebar-footer";

/*
 * Failure modes:
 * - Refreshing the databases says they were refreshed when the request failed.
 */

const answerDatabases = (refreshFails: boolean) => {
	let listed = 0;

	fakeServer(
		{
			"GET /connections": {
				data: {
					data: {
						connections: [],
						active: {
							id: null,
							connectionId: "test-connection",
							dbType: "pg",
							readOnly: false,
						},
					},
				},
			},
			"GET /databases": () =>
				listed++ > 0 && refreshFails
					? { status: 503, data: { error: "Server unreachable" } }
					: { data: { data: { databases: [{ name: "shop" }] } } },
		},
		rootApi,
	);
};

const renderFooter = () => {
	const rootRoute = createRootRoute({
		component: () => (
			<TooltipProvider>
				<SidebarFooter />
				<Toaster />
			</TooltipProvider>
		),
	});

	const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory() });

	render(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
};

describe("SidebarFooter refresh", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	// Sonner keeps toasts across renders, and a new Toaster shows the ones still active.
	afterEach(() => {
		toast.dismiss();
	});

	it("confirms a refresh once the databases are listed again", async () => {
		answerDatabases(false);
		renderFooter();

		const refresh = await screen.findByRole("button", { name: "Refresh databases" });
		await screen.findByText("shop");
		await userEvent.click(refresh);

		expect(await screen.findByText("Databases refreshed")).toBeInTheDocument();
	});

	it("reports a failed refresh instead of confirming it", async () => {
		answerDatabases(true);
		renderFooter();

		const refresh = await screen.findByRole("button", { name: "Refresh databases" });
		await screen.findByText("shop");
		await userEvent.click(refresh);

		expect(await screen.findByText("Server unreachable")).toBeInTheDocument();
		expect(screen.queryByText("Databases refreshed")).not.toBeInTheDocument();
	});
});
