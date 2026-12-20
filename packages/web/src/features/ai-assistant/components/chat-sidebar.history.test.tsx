import type { ChatActiveViewSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { connectTo } from "../../../../tests/connection";
import { renderAtPath } from "../../../../tests/router";
import { useAiSettingsStore } from "../stores/ai-settings.store";
import { useChatHistoryStore } from "../stores/chat-history.store";
import { ChatSidebar } from "./chat-sidebar";

// Failure modes:
// 1. Changing the model, the provider or schema sharing rebuilds the chat and drops the conversation.
// 2. Switching to another database and back loses the first database's conversation.
// 3. New Chat leaves the old conversation to come back after a database round trip.
// 4. The request carries the table open when the chat started, not the one open now.

/** The body of each chat request: what the server receives under `data`. */
const requests: (ChatActiveViewSchemaType & { db: string })[] = [];

// Only the network is faked; the real chat client builds the messages and the request body.
vi.mock("@tanstack/ai-react", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/ai-react")>()),
	fetchServerSentEvents: () => ({
		async *connect(
			_messages: unknown,
			data: ChatActiveViewSchemaType & { db: string },
			_signal: AbortSignal,
			run: { threadId: string; runId: string },
		) {
			requests.push(data);
			const ids = { threadId: run.threadId, runId: run.runId, timestamp: Date.now() };
			const messageId = `answer-${requests.length}`;
			yield { type: "RUN_STARTED", ...ids };
			yield {
				type: "TEXT_MESSAGE_START",
				messageId,
				role: "assistant",
				timestamp: Date.now(),
			};
			yield {
				type: "TEXT_MESSAGE_CONTENT",
				messageId,
				delta: "Noted.",
				timestamp: Date.now(),
			};
			yield { type: "TEXT_MESSAGE_END", messageId, timestamp: Date.now() };
			yield { type: "RUN_FINISHED", ...ids };
		},
	}),
}));

vi.mock("../hooks/use-ai-quota", () => ({
	useAiQuota: () => ({
		provider: "gemini",
		isByokReady: true,
		hasPersonalKey: false,
		usesHostedQuota: false,
		rateLimit: undefined,
		refetchRateLimit: vi.fn(),
		canSend: true,
	}),
}));

vi.mock("@/hooks/use-tables-list", () => ({ useTablesList: () => ({ tablesList: [] }) }));

const renderAssistant = (path = "/table/contributors?tableSchema=public") =>
	renderAtPath(
		<TooltipProvider>
			<ChatSidebar />
		</TooltipProvider>,
		path,
	);

const send = async (text: string) => {
	await userEvent.type(
		await screen.findByPlaceholderText("Type a message..."),
		`${text}{Enter}`,
	);
	expect(await screen.findByText(text)).toBeInTheDocument();
	expect(await screen.findAllByText("Noted.")).not.toHaveLength(0);
};

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "main" });
	connectTo("pg");
	useAiSettingsStore.setState({ includeSchemaInAiContext: true });
	useOverlayStore.setState({ openOverlays: ["ai-assistant.chat"] });
});

afterEach(() => {
	requests.length = 0;
	useOverlayStore.setState(useOverlayStore.getInitialState(), true);
	useChatHistoryStore.setState(useChatHistoryStore.getInitialState(), true);
});

// The real chat client streams each answer, so a send takes a few renders more than a mock.
describe("AI Assistant conversation", { timeout: 15_000 }, () => {
	it("keeps the conversation through model and schema-sharing changes", async () => {
		renderAssistant();
		await send("How many contributors are active?");

		await act(async () => useAiSettingsStore.getState().setModel("gemini-other"));
		await act(async () => useAiSettingsStore.getState().setIncludeSchemaInAiContext(false));

		expect(screen.getByText("How many contributors are active?")).toBeInTheDocument();
	});

	it("restores each database's conversation when switching back, until New Chat clears it", async () => {
		renderAssistant();
		await send("Question about main");

		await act(async () => useDatabaseStore.setState({ selectedDatabase: "analytics" }));
		expect(screen.queryByText("Question about main")).not.toBeInTheDocument();
		await send("Question about analytics");

		await act(async () => useDatabaseStore.setState({ selectedDatabase: "main" }));
		expect(await screen.findByText("Question about main")).toBeInTheDocument();
		expect(screen.queryByText("Question about analytics")).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: /New Chat/ }));
		await act(async () => useDatabaseStore.setState({ selectedDatabase: "analytics" }));
		await act(async () => useDatabaseStore.setState({ selectedDatabase: "main" }));

		expect(await screen.findByText("Start a new conversation")).toBeInTheDocument();
		expect(screen.queryByText("Question about main")).not.toBeInTheDocument();
	});

	it("sends the table open at the time of each message, without restarting the chat", async () => {
		const { router } = renderAssistant(
			`/table/contributors?tableSchema=public&filters=${encodeURIComponent(
				JSON.stringify([
					{ columnName: "email", operator: "ilike", value: "secret@example.com" },
				]),
			)}`,
		);

		expect(await screen.findByText("public.contributors")).toBeInTheDocument();
		await send("First question");

		await act(async () => router.history.push("/table/projects?tableSchema=public"));
		expect(await screen.findByText("public.projects")).toBeInTheDocument();
		await send("Second question");

		expect(screen.getByText("First question")).toBeInTheDocument();
		expect(requests[0]).toMatchObject({
			activeTable: "contributors",
			activeSchema: "public",
			activeFilterColumns: ["email"],
		});
		// Filter values are row data; only the filtered column names are shared.
		expect(JSON.stringify(requests[0])).not.toContain("secret@example.com");
		expect(requests[1]).toMatchObject({ activeTable: "projects", activeSchema: "public" });
	});

	it("shares no open table, and shows none, when schema sharing is off", async () => {
		useAiSettingsStore.setState({ includeSchemaInAiContext: false });
		renderAssistant();
		await send("Anything");

		expect(screen.queryByText("public.contributors")).not.toBeInTheDocument();
		expect(requests[0]).not.toHaveProperty("activeTable");
		expect(JSON.stringify(requests[0])).not.toContain("contributors");
	});
});
