import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { posthogAnalytics } from "@/lib/posthog";
import {
	askAssistant,
	draftQueryWithAssistant,
	openAssistant,
} from "./assistant-request.store";
import { useDatabaseStore } from "./database.store";
import { useOverlayStore } from "./overlay.store";

/*
 * Failure modes:
 * - Opening the assistant from the runner, the command palette or a failed query records no
 *   `chat_opened`, so the event counts only the nav button.
 * - A prompt sent to an assistant that is already open counts as another opening.
 */

describe("opening the assistant", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ dbType: "pg" });
		useOverlayStore.setState({ openOverlays: [] });
	});

	afterEach(() => vi.restoreAllMocks());

	it("records chat_opened once per opening, whichever way it opens", () => {
		const capture = vi.spyOn(posthogAnalytics, "capture");

		askAssistant("Explain the orders table");
		askAssistant("And the customers table");
		openAssistant();
		useOverlayStore.getState().closeOverlay("chat.assistant");
		draftQueryWithAssistant();

		expect(capture.mock.calls).toEqual([
			["chat_opened", { db_type: "pg" }],
			["chat_opened", { db_type: "pg" }],
		]);
	});
});
