import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { getConnectionId, rootApi } from "@/shared/api";
import { connectionKeys } from "@/shared/query/keys";
import { fakeServer } from "../../../../tests/api";
import { ConnectScreen } from "./connect-screen";

const navigate = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	useNavigate: () => navigate,
}));

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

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
		active: { id: sample.id, dbType: "sqlite", connectionId: "tab-sample" },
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

	render(
		<QueryClientProvider client={queryClient}>
			<ConnectScreen />
		</QueryClientProvider>,
	);

	return sent;
};

describe("ConnectScreen sample database", () => {
	it("opens the sample database in one click when nothing is saved", async () => {
		const sent = renderScreen([]);

		await userEvent.click(await screen.findByRole("button", { name: "Try sample database" }));

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/", search: {} }));
		expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
			"/connections/sample",
		]);
		expect(getConnectionId()).toBe("tab-sample");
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
	};

	// A new tab first hears of the connection another tab opened last.
	const listed = {
		data: {
			data: {
				connections: [sample, appA],
				active: { id: sample.id, dbType: "sqlite", connectionId: "tab-sample" },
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
							active: { id: appA.id, dbType: "sqlite", connectionId: "tab-app-a" },
						},
					},
				},
			},
			rootApi,
		);

		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
		});

		render(
			<QueryClientProvider client={queryClient}>
				<ConnectScreen openId={openId} />
			</QueryClientProvider>,
		);

		return { sent, queryClient };
	};

	it("connects this tab to that saved connection once, without a click", async () => {
		const { sent } = renderOpening(appA.id);

		await waitFor(() => expect(getConnectionId()).toBe("tab-app-a"));
		expect(navigate).toHaveBeenCalledWith({ to: "/", search: {} });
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
