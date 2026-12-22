import { Toaster } from "@db-studio/ui/sonner";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyButton } from "./copy-button";

/*
 * Failure modes:
 * - The clipboard refuses the write and the button says nothing, or flashes its check mark.
 */

const renderButton = () =>
	render(
		<>
			<CopyButton
				value="orders"
				label="Copy name"
			/>
			<Toaster />
		</>,
	);

describe("CopyButton", () => {
	// Sonner keeps toasts across renders, and a new Toaster shows the ones still active.
	afterEach(() => {
		toast.dismiss();
		vi.restoreAllMocks();
	});

	it("says so when the clipboard refuses the write, without a check mark", async () => {
		vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
			new DOMException("Write permission denied.", "NotAllowedError"),
		);
		renderButton();

		await userEvent.click(screen.getByRole("button", { name: "Copy name" }));

		expect(await screen.findByText("Could not copy to the clipboard")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Copy name" })).toBeInTheDocument();
	});
});
