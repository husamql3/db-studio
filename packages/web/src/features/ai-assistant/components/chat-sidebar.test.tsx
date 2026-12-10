import { TooltipProvider } from "@db-studio/ui/tooltip";
import { act, fireEvent, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunnerHeader } from "@/features/query-runner/components/runner-header";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { renderAtPath } from "../../../../tests/router";
import { useAssistantRequestStore } from "../stores/assistant-request.store";
import { ChatSidebar } from "./chat-sidebar";

const sendMessage = vi.fn();

// Stable like the real hook's result: the sidebar re-registers its controller when these change.
const chat = { messages: [], sendMessage, isLoading: false, clear: vi.fn(), stop: vi.fn() };

vi.mock("@tanstack/ai-react", () => ({
	fetchServerSentEvents: vi.fn(),
	useChat: () => chat,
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
	renderAtPath(
		<Wrapper>
			<RunnerHeader
				isExecutingQuery={false}
				handleButtonClick={vi.fn()}
				handleFormatQuery={vi.fn()}
				handleSaveQuery={vi.fn()}
				handleFavorite={vi.fn()}
				isFavorite={false}
				queryId=""
				hasUnsavedChanges={false}
				queryResult={null}
				currentQuery={currentQuery}
				hasSelection={false}
			/>
			<ChatSidebar />
		</Wrapper>,
		"/runner",
	);

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "main", dbType: "sqlite" });
});

afterEach(() => {
	sendMessage.mockReset();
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
			useOverlayStore.getState().openOverlay("chat.assistant");
		});

		expect(
			await screen.findByRole("button", { name: "Show the latest 10 rows from satellites" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /users|orders/ })).not.toBeInTheDocument();
	});
});
