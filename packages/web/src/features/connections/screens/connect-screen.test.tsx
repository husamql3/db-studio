import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { getConnectionId, rootApi } from "@/shared/api";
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
