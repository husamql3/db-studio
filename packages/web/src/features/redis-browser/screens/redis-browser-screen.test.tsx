import type { KeyDetailsResultSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQueryState } from "nuqs";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { fakeServer, type SentRequest } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { SELECTED_KEY_PARAM } from "../hooks/use-redis-browser";
import { encodeTextValue } from "../utils/redis-value-codec";
import { RedisBrowserScreen } from "./redis-browser-screen";

// The delete dialog a test leaves open would hide the next test's page behind it.
beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "0" });
	useOverlayStore.setState({ openOverlays: [] });
	connectTo("redis");
});

describe("Open in runner", () => {
	// The runner reads a backslash inside quotes as "take the next character as is", so
	// JSON-escaped control characters reached Redis as a different key.
	it.each([
		["a tab", "tab\there", 'HGETALL "tab\there"'],
		["a control character", "a\u0001b", "HGETALL a\u0001b"],
	])("loads a key with %s as the runner reads it back", async (_, name, command) => {
		const key = encodeTextValue(name);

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
	const key = encodeTextValue("session:1");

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

	const openDeleteDialog = async (
		deleteAnswer: (request: SentRequest) => { status?: number; data: unknown },
	) => {
		const sent = fakeServer({
			[`GET /keys/${key.base64}`]: { data: { data: detail } },
			[`DELETE /keys/${key.base64}`]: deleteAnswer,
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

		return { sent, dialog, user };
	};

	// Another client changed the key, so the delete answers a 412 revision conflict.
	it("keeps the dialog through a revision conflict and offers to delete anyway", async () => {
		const { sent, dialog, user } = await openDeleteDialog(({ params }) =>
			params.force
				? { data: { data: { deleted: true } } }
				: { status: 412, data: { error: "The key changed since it was read" } },
		);

		await user.click(await within(dialog).findByRole("button", { name: "Delete anyway" }));

		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
		expect(
			sent.filter(({ method }) => method === "DELETE").map(({ params }) => params.force),
		).toEqual([false, true]);
	});

	// 409 also means the connection closed; deleting anyway would fail the same way forever.
	it("does not offer to delete anyway when the connection closed", async () => {
		const { dialog } = await openDeleteDialog(() => ({
			status: 409,
			data: { error: "The connection closed. Reload the page." },
		}));

		await waitFor(() =>
			expect(within(dialog).getByRole("button", { name: "Delete" })).toBeEnabled(),
		);
		expect(within(dialog).queryByText("Revision conflict")).not.toBeInTheDocument();
		expect(
			within(dialog).queryByRole("button", { name: "Delete anyway" }),
		).not.toBeInTheDocument();
	});
});

describe("Rename key", () => {
	// 409 also means the new name exists; overwriting skips only the revision check, so it
	// would fail the same way.
	it("does not offer to overwrite a rename onto a key that exists", async () => {
		const key = encodeTextValue("a");

		const detail: KeyDetailsResultSchemaType = {
			key,
			type: "string",
			ttlMs: -1,
			memoryBytes: 64,
			length: 1,
			revision: "rev-1",
			value: { kind: "string", value: encodeTextValue("x"), truncated: false },
			nextCursor: null,
			hasMore: false,
		};

		const sent = fakeServer({
			[`GET /keys/${key.base64}`]: { data: { data: detail } },
			[`POST /keys/${key.base64}/actions`]: {
				status: 409,
				data: { error: "Key already exists" },
			},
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
		await user.click(await screen.findByRole("button", { name: "Edit" }));
		const name = screen.getByRole("textbox", { name: "Rename key" });
		await user.clear(name);
		await user.type(name, "b{Enter}");

		await waitFor(() => expect(sent.some(({ method }) => method === "POST")).toBe(true));
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Rename key" })).toBeEnabled(),
		);
		expect(screen.queryByText("Revision conflict")).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Overwrite" })).not.toBeInTheDocument();
	});
});

describe("Revision conflict", () => {
	const stringKey = (name: string): KeyDetailsResultSchemaType => ({
		key: encodeTextValue(name),
		type: "string",
		ttlMs: -1,
		memoryBytes: 64,
		length: 1,
		revision: `rev-${name}`,
		value: { kind: "string", value: encodeTextValue("x"), truncated: false },
		nextCursor: null,
		hasMore: false,
	});

	/** Selects another key, as the key navigator does. */
	const SelectKey = ({ name }: { name: string }) => {
		const [, setSelectedKey] = useQueryState(SELECTED_KEY_PARAM);

		return (
			<button
				type="button"
				onClick={() => void setSelectedKey(encodeTextValue(name).base64)}
			>
				Select {name}
			</button>
		);
	};

	// Overwrite sent the pending change of the key that conflicted to the key selected next.
	it("drops a conflict when another key is selected", async () => {
		const a = stringKey("a");
		const b = stringKey("b");

		const sent = fakeServer({
			[`GET /keys/${a.key.base64}`]: { data: { data: a } },
			[`GET /keys/${b.key.base64}`]: { data: { data: b } },
			[`POST /keys/${a.key.base64}/actions`]: {
				status: 412,
				data: { error: "The key changed since it was read" },
			},
		});

		render(
			<QueryClientProvider client={new QueryClient()}>
				<NuqsTestingAdapter
					searchParams={{ key: a.key.base64 }}
					hasMemory
				>
					<TooltipProvider>
						<SelectKey name="b" />
						<RedisBrowserScreen />
					</TooltipProvider>
				</NuqsTestingAdapter>
			</QueryClientProvider>,
		);

		const user = userEvent.setup();
		await user.click(await screen.findByRole("button", { name: "Edit" }));
		const name = screen.getByRole("textbox", { name: "Rename key" });
		await user.clear(name);
		await user.type(name, "c{Enter}");
		await screen.findByRole("button", { name: "Overwrite" });

		await user.click(screen.getByRole("button", { name: "Select b" }));
		await waitFor(() => expect(sent.some(({ url }) => url.endsWith(b.key.base64))).toBe(true));
		await screen.findByRole("button", { name: "Edit" });

		expect(screen.queryByRole("button", { name: "Overwrite" })).not.toBeInTheDocument();
	});
});
