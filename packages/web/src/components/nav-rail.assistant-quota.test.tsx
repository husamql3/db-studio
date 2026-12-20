import type { RateLimitResponse } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../tests/api";
import { connectTo } from "../../tests/connection";
import { renderAtPath } from "../../tests/router";
import { NavRail } from "./nav-rail";

// Failure modes of the hosted-quota state (an unreachable AI proxy, issue: UX fix #4):
// 1. the proxy being unreachable reads as an exhausted quota: red nav-rail dot, "0/3" in the
//    header, and the "limit is exhausted" banner for a user who sent nothing;
// 2. no way to check again once the proxy is back;
// 3. the exhausted banner flashing while the quota is still loading;
// 4. a real exhausted quota no longer reported as one.

const chat = {
	messages: [],
	sendMessage: vi.fn(),
	isLoading: false,
	clear: vi.fn(),
	stop: vi.fn(),
};

vi.mock("@tanstack/ai-react", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/ai-react")>()),
	fetchServerSentEvents: vi.fn(),
	useChat: () => chat,
}));

const answerLimit = (data: RateLimitResponse) => {
	fakeServer({ "GET /chat/limit": { data: { data } } }, rootApi);
};

const answerUnreachable = () => {
	fakeServer(
		{ "GET /chat/limit": { status: 503, data: { error: "Message limit unavailable" } } },
		rootApi,
	);
};

const renderOpenAssistant = () => {
	useOverlayStore.getState().openOverlay("ai-assistant.chat");

	return renderAtPath(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<TooltipProvider>
				<NavRail />
			</TooltipProvider>
		</QueryClientProvider>,
	);
};

const indicator = () => screen.getByTestId("chat-status-indicator");

const { adapter: rootAdapter } = rootApi.defaults;
const { adapter: apiAdapter } = api.defaults;

// The sidebar is lazy-loaded; a cold import can outlast `findBy`'s timeout in the first test.
beforeAll(() => import("@/features/ai-assistant/components/chat-sidebar"));

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "main" });
	connectTo("pg");
	// The engine routes (the table list for the starter suggestions) are not under test.
	fakeServer({});
});

afterEach(() => {
	// Unmount before the real adapters return, or the re-render the store reset causes reaches
	// the network.
	cleanup();
	rootApi.defaults.adapter = rootAdapter;
	api.defaults.adapter = apiAdapter;
	useOverlayStore.setState(useOverlayStore.getInitialState(), true);
});

describe("hosted AI quota", () => {
	it("reports an unreachable AI service instead of an exhausted quota", async () => {
		answerUnreachable();
		renderOpenAssistant();

		// The rail reads the quota first and the chat checks again as it opens.
		await waitFor(() =>
			expect(screen.getByText(/AI service is currently unreachable/)).toBeInTheDocument(),
		);
		expect(screen.queryByText(/hosted AI limit is exhausted/)).not.toBeInTheDocument();
		expect(screen.queryByText("0/3")).not.toBeInTheDocument();
		expect(indicator()).toHaveClass("bg-zinc-500");
		expect(indicator()).not.toHaveClass("bg-red-500");
	});

	it("checks the AI service again on Retry", async () => {
		answerUnreachable();
		renderOpenAssistant();

		const retry = await screen.findByRole("button", { name: "Retry" });
		answerLimit({ limit: 3, used: 0, remaining: 3 });
		await userEvent.click(retry);

		expect(await screen.findByText("3/3")).toBeInTheDocument();
		expect(screen.queryByText(/AI service is currently unreachable/)).not.toBeInTheDocument();
		expect(indicator()).not.toHaveClass("bg-zinc-500");
	});

	it("does not claim the quota is exhausted while it is still loading", async () => {
		rootApi.defaults.adapter = () => new Promise(() => {});
		renderOpenAssistant();

		expect(await screen.findByPlaceholderText("Type a message...")).toBeInTheDocument();
		expect(screen.queryByText(/hosted AI limit is exhausted/)).not.toBeInTheDocument();
		expect(indicator()).not.toHaveClass("bg-red-500");
	});

	it("still reports a quota the proxy confirmed as used up", async () => {
		answerLimit({ limit: 3, used: 3, remaining: 0 });
		renderOpenAssistant();

		expect(await screen.findByText("0/3")).toBeInTheDocument();
		expect(screen.getByText(/hosted AI limit is exhausted/)).toBeInTheDocument();
		expect(indicator()).toHaveClass("bg-red-500");
	});
});
