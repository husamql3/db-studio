import type { KeyDetailsResultSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { encodeTextValue } from "../lib/redis-value-codec";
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

describe("Delete key", () => {
	// Another client changed the key, so the delete answers a 409 revision conflict.
	it("keeps the dialog through a revision conflict and offers to delete anyway", async () => {
		const key = encodeTextValue("session:1");
		useDatabaseStore.setState({ selectedDatabase: "0" });
		useOverlayStore.setState({ openOverlays: [] });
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

		const sent = fakeServer({
			[`GET /keys/${key.base64}`]: { data: { data: detail } },
			[`DELETE /keys/${key.base64}`]: ({ params }) =>
				params.force
					? { data: { data: { deleted: true } } }
					: { status: 409, data: { error: "The key changed since it was read" } },
		});

		render(
			<QueryClientProvider client={new QueryClient()}>
				<NuqsTestingAdapter searchParams={{ key: key.base64 }}>
					<TooltipProvider>
						<RedisBrowserScreen />
					</TooltipProvider>
				</NuqsTestingAdapter>
			</QueryClientProvider>,
		);

		const user = userEvent.setup();
		await user.click(await screen.findByRole("button", { name: "Delete" }));
		const dialog = await screen.findByRole("alertdialog");
		await user.click(within(dialog).getByRole("button", { name: "Delete" }));
		await user.click(await within(dialog).findByRole("button", { name: "Delete anyway" }));

		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
		expect(
			sent.filter(({ method }) => method === "DELETE").map(({ params }) => params.force),
		).toEqual([false, true]);
	});
});
