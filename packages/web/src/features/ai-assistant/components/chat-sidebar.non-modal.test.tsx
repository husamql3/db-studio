import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { ChatSidebar } from "./chat-sidebar";

vi.mock("../hooks/use-ai-quota", () => ({
	useAiQuota: () => ({ rateLimit: undefined, hasPersonalKey: false }),
}));

vi.mock("@/hooks/use-tables-list", () => ({ useTablesList: () => ({ tablesList: [] }) }));

const isOpen = () => useOverlayStore.getState().isOverlayOpen("ai-assistant.chat");

describe("ChatSidebar", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: null });
		useOverlayStore.setState({ openOverlays: ["ai-assistant.chat"] });
	});

	it("keeps the page behind it usable, and stays open while it is used", async () => {
		const onEdit = vi.fn();
		const user = userEvent.setup();
		render(
			<>
				<button
					type="button"
					onClick={onEdit}
				>
					Editor
				</button>
				<ChatSidebar />
			</>,
		);
		expect(await screen.findByRole("dialog", { name: /AI Assistant/ })).toBeInTheDocument();

		// A modal sheet sets pointer-events: none on the page, which userEvent refuses to click.
		await user.click(screen.getByRole("button", { name: "Editor" }));

		expect(onEdit).toHaveBeenCalledOnce();
		expect(isOpen()).toBe(true);
		expect(screen.getByRole("dialog", { name: /AI Assistant/ })).toBeInTheDocument();
	});

	it("closes from its X button", async () => {
		const user = userEvent.setup();
		render(<ChatSidebar />);

		await user.click(await screen.findByRole("button", { name: "Close AI Assistant" }));

		expect(isOpen()).toBe(false);
	});
});
