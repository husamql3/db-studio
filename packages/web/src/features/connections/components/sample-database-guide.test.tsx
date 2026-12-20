import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveConnection, rootApi } from "@/shared/api";
import { openInRunner } from "@/stores/runner-request.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { useSampleGuideStore } from "../stores/sample-guide.store";
import { SampleDatabaseGuide } from "./sample-database-guide";

const navigate = vi.hoisted(() => vi.fn());

vi.mock("@/stores/runner-request.store", () => ({ openInRunner: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
		<a
			href="/"
			onClick={(e) => {
				e.preventDefault();
				onClick?.();
			}}
		>
			{children}
		</a>
	),
	useNavigate: () => navigate,
}));

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

const sample: ConnectionSummarySchemaType = {
	id: "saved-sample",
	name: "My shop",
	color: null,
	readOnly: false,
	lastUsedAt: 1,
	dbType: "sqlite",
	maskedUrl: "sqlite:///home/ada/.dbstudio/sample.sqlite",
	isSample: true,
};

const production: ConnectionSummarySchemaType = {
	...sample,
	id: "saved-pg",
	name: "Production",
	dbType: "pg",
	maskedUrl: "postgres://ada:••••@db/prod",
	isSample: false,
};

const stateOn = (
	active: ConnectionSummarySchemaType,
	connectionId = "tab-1",
): ConnectionsStateSchemaType => ({
	connections: [sample, production],
	active: { id: active.id, dbType: active.dbType, connectionId, readOnly: false },
	startupFailure: null,
});

const renderGuide = (active: ConnectionSummarySchemaType) => {
	connectTo(active.dbType, false, active.id);

	const sent = fakeServer(
		{
			"GET /connections": { data: { data: stateOn(active) } },
			"POST /connections/sample/reset": { data: { data: stateOn(sample, "tab-reset") } },
		},
		rootApi,
	);

	render(
		<QueryClientProvider
			client={
				new QueryClient({
					defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
				})
			}
		>
			<SampleDatabaseGuide />
		</QueryClientProvider>,
	);

	return sent;
};

const guide = () => screen.findByRole("region", { name: "Sample database guide" });

describe("SampleDatabaseGuide", () => {
	beforeEach(() => {
		navigate.mockClear();
		useSampleGuideStore.setState({ dismissed: false, done: [] });
		vi.mocked(openInRunner).mockClear();
	});

	it("shows on the sample connection, recognized after a rename", async () => {
		renderGuide(sample);

		expect(await guide()).toHaveTextContent("Run a sample JOIN");
	});

	it("stays hidden on any other connection", async () => {
		const sent = renderGuide(production);

		await waitFor(() => expect(sent.map((r) => r.url)).toContain("/connections"));

		expect(screen.queryByRole("region", { name: "Sample database guide" })).toBeNull();
	});

	// Sent before leaving a saved query's page, the runner mounted there takes the JOIN and runs
	// it inside that saved query instead of the scratchpad.
	it("sends a JOIN across customers and orders to the runner once there, and runs it", async () => {
		let resolveNavigation = () => {};

		navigate.mockReturnValueOnce(
			new Promise<void>((resolve) => (resolveNavigation = resolve)),
		);
		renderGuide(sample);

		await userEvent.click(await screen.findByRole("button", { name: /Run a sample JOIN/ }));

		expect(navigate).toHaveBeenCalledWith({ to: "/runner" });
		expect(openInRunner).not.toHaveBeenCalled();

		resolveNavigation();
		await waitFor(() =>
			expect(openInRunner).toHaveBeenCalledWith(
				expect.stringMatching(/FROM customers c\s+JOIN orders o ON o\.customer_id = c\.id/),
				{ run: true },
			),
		);
		expect(
			within(await guide()).getByRole("button", { name: /Run a sample JOIN/ }),
		).toContainElement(screen.getByLabelText("Done"));
	});

	it("stays dismissed once closed", async () => {
		renderGuide(sample);

		await userEvent.click(await screen.findByRole("button", { name: "Dismiss sample guide" }));

		expect(screen.queryByRole("region", { name: "Sample database guide" })).toBeNull();
		expect(JSON.parse(localStorage.getItem("dbstudio-sample-guide") ?? "{}")).toMatchObject({
			state: { dismissed: true },
		});
	});

	it("resets the sample after confirming and moves the tab to the new connection", async () => {
		const sent = renderGuide(sample);

		await userEvent.click(await screen.findByRole("button", { name: "Reset sample" }));

		expect(sent.some((r) => r.url === "/connections/sample/reset")).toBe(false);

		await userEvent.click(await screen.findByRole("button", { name: "Reset" }));

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/", search: {} }));
		expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
			"/connections/sample/reset",
		]);
		expect(getActiveConnection()?.connectionId).toBe("tab-reset");
	});
});
