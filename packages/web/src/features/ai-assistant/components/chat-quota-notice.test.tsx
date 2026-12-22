import { HOSTED_AI_PROVIDER } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { renderAtPath } from "../../../../tests/router";
import { useAiSettingsStore } from "../stores/ai-settings.store";
import { ChatSidebar } from "./chat-sidebar";

/*
 * Failure modes:
 * - The hosted limit cannot be read (the proxy is unreachable), and the chat says it is
 *   exhausted, sending the user to Settings for the wrong reason, with no way to check again.
 */

describe("ChatSidebar quota notice", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		useAiSettingsStore.getState().setProvider(HOSTED_AI_PROVIDER);
		useOverlayStore.getState().openOverlay("ai-assistant.chat");
	});

	it("says the AI service is unreachable, with Retry, when the limit cannot be read", async () => {
		fakeServer(
			{ "GET /chat/limit": { status: 503, data: { error: "Message limit unavailable" } } },
			rootApi,
		);
		fakeServer({ "GET /tables": { data: { data: [] } } });

		renderAtPath(
			<QueryClientProvider
				client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
			>
				<TooltipProvider>
					<ChatSidebar />
				</TooltipProvider>
			</QueryClientProvider>,
		);

		expect(await screen.findByText(/AI service is currently unreachable/)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
		expect(screen.queryByText(/exhausted/)).not.toBeInTheDocument();
	});
});
