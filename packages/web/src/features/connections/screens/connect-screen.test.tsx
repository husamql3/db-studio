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
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { getActiveConnection, rootApi } from "@/shared/api";
import { connectionKeys } from "@/shared/query/keys";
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
	isSample: true,
};

const renderScreen = (connections: ConnectionSummarySchemaType[]) => {
	const opened: ConnectionsStateSchemaType = {
		connections: [sample],
		active: { id: sample.id, dbType: "sqlite", connectionId: "tab-sample", readOnly: false },
		startupFailure: null,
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

	renderAtConnect(queryClient);

	return sent;
};

/** The Connect page, opened for `openId` when given, beside a home page it navigates to. */
const renderAtConnect = (queryClient: QueryClient, openId?: string) => {
	const rootRoute = createRootRoute();

	const router = createRouter({
		routeTree: rootRoute.addChildren([
			createRoute({
				getParentRoute: () => rootRoute,
				path: "/connect",
				component: () => <ConnectScreen openId={openId} />,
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
		renderScreen([
			{ ...sample, id: "saved-pg", name: "Production", dbType: "pg", isSample: false },
		]);

		await screen.findByText("Production");

		expect(screen.getAllByRole("button", { name: "Try sample database" })).toHaveLength(1);
	});
});

describe("ConnectScreen opened for a saved connection (/connect?open=<id>)", () => {
	const appA: ConnectionSummarySchemaType = {
		...sample,
		id: "saved-app-a",
		name: "dev.sqlite",
		maskedUrl: "sqlite:///work/app-a/dev.sqlite",
		isSample: false,
	};

	// A new tab first hears of the connection another tab opened last.
	const listed = {
		data: {
			data: {
				connections: [sample, appA],
				active: {
					id: sample.id,
					dbType: "sqlite",
					connectionId: "tab-sample",
					readOnly: false,
				},
				startupFailure: null,
			},
		},
	};

	const renderOpening = (openId: string, failedLoads = 0) => {
		let loads = 0;

		const sent = fakeServer(
			{
				"GET /connections": () =>
					++loads <= failedLoads ? { status: 503, data: {} } : listed,
				"POST /connections/saved-app-a/connect": {
					data: {
						data: {
							connections: [sample, appA],
							active: {
								id: appA.id,
								dbType: "sqlite",
								connectionId: "tab-app-a",
								readOnly: false,
							},
							startupFailure: null,
						},
					},
				},
			},
			rootApi,
		);

		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
		});

		renderAtConnect(queryClient, openId);

		return { sent, queryClient };
	};

	it("connects this tab to that saved connection once, without a click", async () => {
		const { sent } = renderOpening(appA.id);

		expect(await screen.findByText("Home page")).toBeInTheDocument();
		expect(getActiveConnection()?.connectionId).toBe("tab-app-a");
		expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
			"/connections/saved-app-a/connect",
		]);
	});

	it("connects nothing when the id names no saved connection", async () => {
		const { sent } = renderOpening("deleted-id");

		await screen.findByText("dev.sqlite");

		expect(sent.some((r) => r.method === "POST")).toBe(false);
	});

	it("waits out a server that cannot be reached, then connects once the list loads", async () => {
		const error = vi.spyOn(toast, "error");
		const { sent, queryClient } = renderOpening(appA.id, 1);

		await waitFor(() =>
			expect(queryClient.getQueryState(connectionKeys.state())?.status).toBe("error"),
		);
		await act(() => queryClient.refetchQueries({ queryKey: connectionKeys.state() }));

		await waitFor(() =>
			expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
				"/connections/saved-app-a/connect",
			]),
		);
		expect(error).not.toHaveBeenCalledWith("That saved connection no longer exists");
	});
});
