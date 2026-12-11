import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { history } from "@/lib/history";
import { useDatabaseStore } from "@/stores/database.store";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { MessageResponse } from "./message";

const QUERY = "SELECT * FROM items LIMIT 5;";

const answer = (language: string, code = QUERY) =>
	`Here you go:\n\n\`\`\`${language}\n${code}\n\`\`\`\n`;

describe("query code block actions", () => {
	beforeEach(() => {
		history.push("/table");
		useDatabaseStore.setState({ dbType: "pg" });
		useRunnerRequestStore.setState({ request: null });
	});

	it("copies the query and confirms it", async () => {
		const user = userEvent.setup();
		render(<MessageResponse>{answer("sql")}</MessageResponse>);

		await user.click(await screen.findByRole("button", { name: "Copy" }));

		await expect(navigator.clipboard.readText()).resolves.toBe(QUERY);
		expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
	});

	it("leaves Copy as it was when the clipboard refuses the write", async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
			new DOMException("Document is not focused.", "NotAllowedError"),
		);
		render(<MessageResponse>{answer("sql")}</MessageResponse>);

		await user.click(await screen.findByRole("button", { name: "Copy" }));

		expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
	});

	it("opens the query in the runner page from another page", async () => {
		const user = userEvent.setup();
		render(<MessageResponse>{answer("sql")}</MessageResponse>);

		await user.click(await screen.findByRole("button", { name: "Open in Runner" }));

		expect(useRunnerRequestStore.getState().request).toMatchObject({
			query: QUERY,
			run: false,
		});
		expect(window.location.pathname).toBe("/runner");
	});

	it("runs the query in the runner already open, without navigating", async () => {
		history.push("/runner/q1");
		const user = userEvent.setup();
		render(<MessageResponse>{answer("postgresql")}</MessageResponse>);

		expect(
			await screen.findByRole("button", { name: "Insert into Runner" }),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Run" }));

		expect(useRunnerRequestStore.getState().request).toMatchObject({
			query: QUERY,
			run: true,
		});
		expect(window.location.pathname).toBe("/runner/q1");
	});

	it("offers only Copy for a language the connected engine cannot run", async () => {
		render(<MessageResponse>{answer("json", '{ "a": 1 }')}</MessageResponse>);

		expect(await screen.findByRole("button", { name: "Copy" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Run" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Open in Runner" })).not.toBeInTheDocument();
	});
});
