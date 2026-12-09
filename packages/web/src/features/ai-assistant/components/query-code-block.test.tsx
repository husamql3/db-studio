import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRunnerRequestStore } from "@/features/query-runner/stores/runner-request.store";
import { useDatabaseStore } from "@/stores/database.store";
import { MessageResponse } from "./message";

const router = vi.hoisted(() => ({ pathname: "/table", navigate: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => router.navigate,
	useRouterState: ({
		select,
	}: {
		select: (state: { location: { pathname: string } }) => boolean;
	}) => select({ location: { pathname: router.pathname } }),
}));

const QUERY = "SELECT * FROM items LIMIT 5;";

const answer = (language: string, code = QUERY) =>
	`Here you go:\n\n\`\`\`${language}\n${code}\n\`\`\`\n`;

describe("query code block actions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		router.pathname = "/table";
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

	it("opens the query in the runner page from another page", async () => {
		const user = userEvent.setup();
		render(<MessageResponse>{answer("sql")}</MessageResponse>);

		await user.click(await screen.findByRole("button", { name: "Open in Runner" }));

		expect(useRunnerRequestStore.getState().request).toMatchObject({
			query: QUERY,
			run: false,
		});
		expect(router.navigate).toHaveBeenCalledWith({ to: "/runner" });
	});

	it("runs the query in the runner already open, without navigating", async () => {
		router.pathname = "/runner/q1";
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
		expect(router.navigate).not.toHaveBeenCalled();
	});

	it("offers only Copy for a language the connected engine cannot run", async () => {
		render(<MessageResponse>{answer("json", '{ "a": 1 }')}</MessageResponse>);

		expect(await screen.findByRole("button", { name: "Copy" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Run" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Open in Runner" })).not.toBeInTheDocument();
	});
});
