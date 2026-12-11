import type { KeyDetailsResultSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { encodeTextValue } from "../components/redis-value";
import { RedisBrowserScreen } from "./redis-browser-screen";

describe("Open in runner", () => {
	// The runner reads a backslash inside quotes as "take the next character as is", so
	// JSON-escaped control characters reached Redis as a different key.
	it.each([
		["a tab", "tab\there", 'HGETALL "tab\there"'],
		["a control character", "a\u0001b", "HGETALL a\u0001b"],
	])("loads a key with %s as the runner reads it back", async (_, name, command) => {
		const key = encodeTextValue(name);
		useDatabaseStore.setState({ selectedDatabase: "0" });
		connectTo("redis");

		const detail: KeyDetailsResultSchemaType = {
			key,
			type: "hash",
			ttlMs: -1,
			memoryBytes: 64,
			length: 0,
			revision: "rev-1",
			value: { kind: "hash", entries: [] },
			nextCursor: null,
			hasMore: false,
		};

		fakeServer({ [`GET /keys/${key.base64}`]: { data: { data: detail } } });

		const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

		render(
			<QueryClientProvider client={queryClient}>
				<NuqsTestingAdapter searchParams={{ key: key.base64 }}>
					<TooltipProvider>
						<RedisBrowserScreen />
					</TooltipProvider>
				</NuqsTestingAdapter>
			</QueryClientProvider>,
		);

		await userEvent.click(await screen.findByRole("button", { name: /Runner/ }));

		expect(useRunnerRequestStore.getState().request).toMatchObject({
			query: command,
			run: false,
		});
	});
});
