import { Toaster } from "@db-studio/ui/sonner";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
	useBlocker,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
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
 * - Switching database changes it although the page's guard kept the user on the old table.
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
					: { data: { data: { databases: [{ name: "shop" }, { name: "crm" }] } } },
		},
		rootApi,
	);
};

/** A page that blocks every navigation until the user decides, as the unsaved-row guard does. */
const GuardedPage = () => {
	const { status, proceed, reset } = useBlocker({
		shouldBlockFn: () => true,
		withResolver: true,
	});

	return status === "blocked" ? (
		<>
			<button onClick={reset}>Keep editing</button>
			<button onClick={proceed}>Discard changes</button>
		</>
	) : null;
};

const renderFooter = (page?: ReactNode) => {
	const rootRoute = createRootRoute({
		component: () => (
			<TooltipProvider>
				<SidebarFooter />
				{page}
				<Toaster />
			</TooltipProvider>
		),
	});

	const router = createRouter({
		routeTree: rootRoute,
		history: createMemoryHistory({ initialEntries: ["/table/orders"] }),
	});

	render(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return router;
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

describe("SidebarFooter database switch", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		answerDatabases(false);
	});

	const pickCrm = async () => {
		const user = userEvent.setup();
		await user.click(await screen.findByRole("combobox", { name: "Database" }));
		await user.click(await screen.findByRole("option", { name: "crm" }));

		return user;
	};

	// The database changed before the guard asked, so "Keep editing" left the old table on screen
	// with every query running against the other database.
	it("keeps the database when the user keeps editing", async () => {
		const router = renderFooter(<GuardedPage />);
		const user = await pickCrm();

		await user.click(await screen.findByRole("button", { name: "Keep editing" }));

		expect(router.state.location.pathname).toBe("/table/orders");
		expect(useDatabaseStore.getState().selectedDatabase).toBe("shop");

		// The blocked navigation's promise settles when the next one commits, even one to the
		// same home page.
		await router.navigate({ to: "/table", ignoreBlocker: true });
		// Let the footer's handler, queued behind this one, run.
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(useDatabaseStore.getState().selectedDatabase).toBe("shop");
	});

	it("switches the database once the user discards the edits", async () => {
		const router = renderFooter(<GuardedPage />);
		const user = await pickCrm();

		await user.click(await screen.findByRole("button", { name: "Discard changes" }));

		await waitFor(() => expect(useDatabaseStore.getState().selectedDatabase).toBe("crm"));
		expect(router.state.location.pathname).toBe("/table");
	});

	it("switches the database on a page with nothing to lose", async () => {
		renderFooter();
		await pickCrm();

		await waitFor(() => expect(useDatabaseStore.getState().selectedDatabase).toBe("crm"));
	});
});
