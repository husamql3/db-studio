import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { history } from "@/lib/history";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { connectTo } from "../../../../tests/connection";
import { MessageResponse } from "./message";

const QUERY = "SELECT * FROM items LIMIT 5;";

const answer = (language: string, code = QUERY) =>
	`Here you go:\n\n\`\`\`${language}\n${code}\n\`\`\`\n`;

/** The answer inside the app's router, which knows the page it is on. */
const renderAnswer = (markdown: string) => {
	const routeTree = createRootRoute({
		component: () => <MessageResponse>{markdown}</MessageResponse>,
	});

	render(<RouterProvider router={createRouter({ routeTree, history })} />);
};

describe("query code block actions", () => {
	beforeEach(() => {
		history.push("/table");
		connectTo("pg");
		useRunnerRequestStore.setState({ request: null });
	});

	it("copies the query and confirms it", async () => {
		const user = userEvent.setup();
		renderAnswer(answer("sql"));

		await user.click(await screen.findByRole("button", { name: "Copy" }));

		await expect(navigator.clipboard.readText()).resolves.toBe(QUERY);
		expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
	});

	it("leaves Copy as it was when the clipboard refuses the write", async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
			new DOMException("Document is not focused.", "NotAllowedError"),
		);
		renderAnswer(answer("sql"));

		await user.click(await screen.findByRole("button", { name: "Copy" }));

		expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
	});

	it("opens the query in the runner page from another page", async () => {
		const user = userEvent.setup();
		renderAnswer(answer("sql"));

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
		renderAnswer(answer("postgresql"));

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
		renderAnswer(answer("json", '{ "a": 1 }'));

		expect(await screen.findByRole("button", { name: "Copy" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Run" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Open in Runner" })).not.toBeInTheDocument();
	});
});
