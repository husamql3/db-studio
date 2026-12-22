import { TooltipProvider } from "@db-studio/ui/tooltip";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { connectTo } from "../../tests/connection";
import { renderAtPath } from "../../tests/router";
import { NavRail } from "./nav-rail";
// The rail lazy-loads the assistant; loading it up front keeps that import inside the test timeouts.
import "@/features/ai-assistant/components/chat-sidebar";

const chat = {
	messages: [],
	sendMessage: vi.fn(),
	isLoading: false,
	clear: vi.fn(),
	stop: vi.fn(),
};

vi.mock("@tanstack/ai-react", () => ({ fetchServerSentEvents: vi.fn(), useChat: () => chat }));

vi.mock("@/features/ai-assistant/hooks/use-ai-quota", () => ({
	useAiQuota: () => ({
		provider: "gemini",
		isByokReady: true,
		hasPersonalKey: false,
		usesHostedQuota: true,
		rateLimit: { limit: 3, used: 0, remaining: 3 },
		remaining: 3,
		refetchRateLimit: vi.fn(),
		canSend: true,
	}),
}));

vi.mock("@/hooks/use-tables-list", () => ({ useTablesList: () => ({ tablesList: [] }) }));

const isOpen = () => useOverlayStore.getState().isOverlayOpen("ai-assistant.chat");

// happy-dom reports a non-Apple platform, where the shortcut is Ctrl+J.
const pressShortcut = (target: Element | Document = document) =>
	act(async () => {
		fireEvent.keyDown(target, { key: "j", code: "KeyJ", ctrlKey: true });
	});

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "main" });
	connectTo("pg");
});

afterEach(() => {
	useOverlayStore.setState(useOverlayStore.getInitialState(), true);
});

describe("AI Assistant shortcut", () => {
	it("opens the assistant with the message input focused, and closes it from that input", async () => {
		renderAtPath(
			<TooltipProvider>
				<NavRail />
			</TooltipProvider>,
			"/table/contributors",
		);
		await screen.findByRole("button", { name: "Open AI assistant" });

		await pressShortcut();

		const input = await screen.findByPlaceholderText("Type a message...");
		await waitFor(() => expect(input).toHaveFocus());

		await pressShortcut(input);

		expect(isOpen()).toBe(false);
	});

	it("focuses the message input when opened from the nav rail", async () => {
		renderAtPath(
			<TooltipProvider>
				<NavRail />
			</TooltipProvider>,
			"/table/contributors",
		);

		await userEvent.click(await screen.findByRole("button", { name: "Open AI assistant" }));

		const input = await screen.findByPlaceholderText("Type a message...");
		await waitFor(() => expect(input).toHaveFocus());
	});
});
