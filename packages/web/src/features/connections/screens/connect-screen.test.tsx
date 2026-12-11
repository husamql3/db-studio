import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { getActiveConnection, rootApi } from "@/shared/api";
import { fakeServer } from "../../../../tests/api";
import { ConnectScreen } from "./connect-screen";

const sample: ConnectionSummarySchemaType = {
	id: "saved-sample",
	name: "Sample Database",
	color: null,
	readOnly: false,
	lastUsedAt: 1,
	dbType: "sqlite",
	maskedUrl: "sqlite:///home/ada/.dbstudio/sample.sqlite",
};

const renderScreen = (connections: ConnectionSummarySchemaType[]) => {
	const opened: ConnectionsStateSchemaType = {
		connections: [sample],
		active: { id: sample.id, dbType: "sqlite", connectionId: "tab-sample", readOnly: false },
	};

	const sent = fakeServer(
		{
			"GET /connections": { data: { data: { connections, active: null } } },
			"POST /connections/sample": { data: { data: opened } },
		},
		rootApi,
	);

	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	const rootRoute = createRootRoute();

	const router = createRouter({
		routeTree: rootRoute.addChildren([
			createRoute({
				getParentRoute: () => rootRoute,
				path: "/connect",
				component: ConnectScreen,
			}),
			createRoute({
				getParentRoute: () => rootRoute,
				path: "/",
				component: () => <p>Home page</p>,
			}),
		]),
		history: createMemoryHistory({ initialEntries: ["/connect"] }),
	});

	render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return sent;
};

describe("ConnectScreen sample database", () => {
	it("opens the sample database in one click when nothing is saved", async () => {
		const sent = renderScreen([]);

		await userEvent.click(await screen.findByRole("button", { name: "Try sample database" }));

		expect(await screen.findByText("Home page")).toBeInTheDocument();
		expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
			"/connections/sample",
		]);
		expect(getActiveConnection()?.connectionId).toBe("tab-sample");
	});

	it("still offers it beside saved connections", async () => {
		renderScreen([{ ...sample, id: "saved-pg", name: "Production", dbType: "pg" }]);

		await screen.findByText("Production");

		expect(screen.getAllByRole("button", { name: "Try sample database" })).toHaveLength(1);
	});
});
