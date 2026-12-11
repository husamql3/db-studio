import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { RedisCreateKeySheet } from "./redis-create-key-sheet";

describe("RedisCreateKeySheet", () => {
	// A refused create left its rejection unhandled, which the test run reports as an error.
	it("keeps the sheet and its draft open when the server refuses the key", async () => {
		useDatabaseStore.setState({ selectedDatabase: "0" });
		connectTo("redis");
		useOverlayStore.setState({ openOverlays: [] });
		useOverlayStore.getState().openOverlay("redis-browser.create-key");

		const sent = fakeServer({
			"POST /keys": { status: 409, data: { error: "Key already exists" } },
		});

		render(
			<QueryClientProvider client={new QueryClient()}>
				<RedisCreateKeySheet />
			</QueryClientProvider>,
		);

		const user = userEvent.setup();
		await user.type(screen.getByLabelText("Key"), "taken");
		await user.click(screen.getByRole("button", { name: "Create key" }));

		await waitFor(() => expect(sent).toHaveLength(1));
		expect(sent[0].body).toMatchObject({ key: { utf8: "taken" }, type: "string" });
		expect(useOverlayStore.getState().isOverlayOpen("redis-browser.create-key")).toBe(true);
		expect(screen.getByLabelText("Key")).toHaveValue("taken");
	});
});
