/**
 * The hosted quota comes from the proxy through `/chat/limit`, which can take seconds. Ways the
 * quota check can fail the user:
 *
 * 1. While it loads, a "Fix with AI" prompt waits unsent, so the click seems to do nothing.
 * 2. While it loads, the send button is disabled.
 * 3. A quota the proxy reported as used up still lets a message go out.
 * 4. A reply that started while the quota loaded cannot be stopped once the quota turns out
 *    unavailable, because the Stop button shares the send button's disabled state.
 */
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api";
import { askAssistant, useAssistantRequestStore } from "@/stores/assistant-request.store";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { renderAtPath } from "../../../../tests/router";
import { ChatSidebar } from "./chat-sidebar";

const sendMessage = vi.fn();

// Stable like the real hook's result: the sidebar re-registers its controller when these change.
const chat = { messages: [], sendMessage, isLoading: false, clear: vi.fn(), stop: vi.fn() };

vi.mock("@tanstack/ai-react", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/ai-react")>()),
	fetchServerSentEvents: vi.fn(),
	useChat: () => chat,
}));

vi.mock("@/hooks/use-tables-list", () => ({
	useTablesList: () => ({ tablesList: [{ tableName: "satellites", rowCount: 2 }] }),
}));

const renderAssistant = () =>
	renderAtPath(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<NuqsTestingAdapter>
				<TooltipProvider>
					<ChatSidebar />
				</TooltipProvider>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
		"/runner",
	);

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "main" });
	connectTo("sqlite");
});

afterEach(() => {
	chat.isLoading = false;
	sendMessage.mockReset();
	useOverlayStore.setState(useOverlayStore.getInitialState(), true);
	useAssistantRequestStore.setState(useAssistantRequestStore.getInitialState(), true);
});

describe("hosted quota", () => {
	it("sends a Fix with AI prompt while the quota is still loading", async () => {
		// The proxy has not answered yet.
		rootApi.defaults.adapter = () => new Promise(() => {});
		renderAssistant();

		await act(async () => {
			askAssistant("Fix this query");
		});

		await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith("Fix this query"));
		expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
	});

	it("sends nothing once the proxy reports the quota used up", async () => {
		fakeServer(
			{ "GET /chat/limit": { data: { data: { limit: 3, used: 3, remaining: 0 } } } },
			rootApi,
		);
		renderAssistant();

		await act(async () => {
			useOverlayStore.getState().openOverlay("ai-assistant.chat");
		});
		expect(await screen.findByText(/hosted AI limit is exhausted/)).toBeInTheDocument();

		await act(async () => {
			askAssistant("Fix this query");
		});

		expect(sendMessage).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
	});

	it("keeps Stop usable while a reply streams, even once the quota turns out unavailable", async () => {
		chat.isLoading = true;
		fakeServer(
			{ "GET /chat/limit": { status: 503, data: { error: "Message limit unavailable" } } },
			rootApi,
		);
		renderAssistant();

		await act(async () => {
			useOverlayStore.getState().openOverlay("ai-assistant.chat");
		});

		expect(await screen.findByText(/AI service is currently unreachable/)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Stop" })).toBeEnabled();
	});
});
