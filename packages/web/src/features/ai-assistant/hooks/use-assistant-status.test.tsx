/**
 * Failure mode: the hosted quota stays cached after a switch to a provider without a key, so the
 * button still promises hosted messages the chat cannot send.
 */
import { HOSTED_AI_PROVIDER } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { fakeServer } from "../../../../tests/api";
import { useAiSettingsStore } from "../stores/ai-settings.store";
import { useAssistantStatus } from "./use-assistant-status";

describe("useAssistantStatus", () => {
	it("drops the hosted quota once another provider without a key is chosen", async () => {
		fakeServer(
			{ "GET /chat/limit": { data: { data: { limit: 10, used: 3, remaining: 7 } } } },
			rootApi,
		);
		useAiSettingsStore.getState().setProvider(HOSTED_AI_PROVIDER);
		const queryClient = new QueryClient();

		const { result } = renderHook(useAssistantStatus, {
			wrapper: ({ children }: { children: ReactNode }) => (
				<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
			),
		});

		await waitFor(() => expect(result.current.label).toBe("7/10 messages remaining"));

		act(() => useAiSettingsStore.getState().setProvider("openai"));

		expect(result.current).toEqual({ color: "bg-red-500", label: "AI Assistant" });
	});
});
