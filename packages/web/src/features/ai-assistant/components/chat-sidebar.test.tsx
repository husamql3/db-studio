import { TooltipProvider } from "@db-studio/ui/tooltip";
import type { UIMessage } from "@tanstack/ai-react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunnerHeader } from "@/features/query-runner/components/runner-header";
import { useAssistantRequestStore } from "@/stores/assistant-request.store";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { connectTo } from "../../../../tests/connection";
import { ChatSidebar } from "./chat-sidebar";

const sendMessage = vi.fn();

let messages: UIMessage[] = [];
let isLoading = false;

vi.mock("@tanstack/ai-react", () => ({
	fetchServerSentEvents: vi.fn(),
	useChat: () => ({ messages, sendMessage, isLoading, stop: vi.fn() }),
}));

vi.mock("../hooks/use-ai-quota", () => ({
	useAiQuota: () => ({
		provider: "hosted",
		isByokReady: true,
		hasPersonalKey: false,
		usesHostedQuota: true,
		rateLimit: { limit: 3, used: 0, remaining: 3 },
		refetchRateLimit: vi.fn(),
		canSend: true,
	}),
}));

// The open-table context has its own tests (chat-context.test.tsx); these render no router.
vi.mock("../hooks/use-active-view", () => ({ useActiveView: () => ({}) }));

vi.mock("@/hooks/use-tables-list", () => ({
	useTablesList: () => ({
		tablesList: [
			{ tableName: "satellites", rowCount: 2 },
			{ tableName: "telemetry_readings", rowCount: 2 },
		],
	}),
}));

const Wrapper = ({ children }: { children: ReactNode }) => (
	<NuqsTestingAdapter>
		<TooltipProvider>{children}</TooltipProvider>
	</NuqsTestingAdapter>
);

const renderRunnerWithAssistant = (currentQuery = "") =>
	render(
		<Wrapper>
			<RunnerHeader
				query={currentQuery}
				isExecuting={false}
				result={undefined}
				view="table"
				onViewChange={vi.fn()}
				onRun={vi.fn()}
			/>
			<ChatSidebar />
		</Wrapper>,
	);

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "main" });
	connectTo("sqlite");
});

afterEach(() => {
	sendMessage.mockReset();
	messages = [];
	isLoading = false;
	useOverlayStore.setState(useOverlayStore.getInitialState(), true);
	useAssistantRequestStore.setState(useAssistantRequestStore.getInitialState(), true);
});

describe("Generate with AI", () => {
	it("opens the assistant with its input focused and sends nothing", async () => {
		renderRunnerWithAssistant();

		const button = await screen.findByRole("button", { name: "Generate a query with AI" });
		await act(async () => {
			fireEvent.click(button);
		});

		const input = await screen.findByPlaceholderText(/Describe the query you need/);
		expect(input).toHaveFocus();
		expect(sendMessage).not.toHaveBeenCalled();
	});

	it("still sends Optimize with AI right away, since it carries the query", async () => {
		renderRunnerWithAssistant("SELECT * FROM satellites");

		const button = await screen.findByRole("button", { name: "Optimize the query with AI" });
		await act(async () => {
			fireEvent.click(button);
		});

		expect(sendMessage).toHaveBeenCalledWith(
			expect.stringContaining("SELECT * FROM satellites"),
		);
	});
});

describe("starter suggestions", () => {
	it("offers prompts about the connected database's own tables", async () => {
		renderRunnerWithAssistant();
		await screen.findByRole("button", { name: "Generate a query with AI" });

		await act(async () => {
			useOverlayStore.getState().openOverlay("ai-assistant.chat");
		});

		expect(
			await screen.findByRole("button", { name: "Show the latest 10 rows from satellites" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /users|orders/ })).not.toBeInTheDocument();
	});
});

describe("reasoning", () => {
	it("tells how long the model thought once its answer arrives", async () => {
		const thinking = { type: "thinking", content: "The orbits live in satellites." } as const;
		messages = [{ id: "reply", role: "assistant", parts: [thinking] }];
		isLoading = true;
		useOverlayStore.getState().openOverlay("ai-assistant.chat");
		const { rerender } = render(<ChatSidebar />, { wrapper: Wrapper });

		expect(await screen.findByRole("button", { name: /Thinking/ })).toBeInTheDocument();

		messages = [
			{
				id: "reply",
				role: "assistant",
				parts: [thinking, { type: "text", content: "Query satellites." }],
			},
		];
		isLoading = false;
		rerender(<ChatSidebar />);

		expect(
			await screen.findByRole("button", { name: /Thought for \d+ seconds/ }),
		).toBeInTheDocument();
		expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();
	});
});
