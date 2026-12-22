import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQueryHistoryStore } from "@/features/query-runner";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { QueryHistoryList } from "./query-history-list";

/*
 * Failure modes:
 * - Clicking an entry loads another entry's query, or runs it instead of only loading it.
 * - The query is handed over before leaving a saved query's page, so it lands in that saved
 *   query instead of the scratchpad.
 * - A failed run looks like a successful one.
 * - Clear history leaves entries behind.
 */

const navigate = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/react-router")>()),
	useNavigate: () => navigate,
}));

const minutesAgo = (minutes: number) => Date.now() - minutes * 60_000;

describe("QueryHistoryList", () => {
	beforeEach(() => {
		navigate.mockReset();
		useRunnerRequestStore.setState({ request: null });
		useQueryHistoryStore.setState({
			entries: [
				{
					query: "SELECT * FROM products;",
					executedAt: minutesAgo(1),
					durationMs: 0.4,
					rowCount: 12,
				},
				{
					query: "SELECT * FROM missing;",
					executedAt: minutesAgo(5),
					error: "no such table: missing",
				},
			],
		});
	});

	it("loads the clicked entry into the runner scratchpad without running it", async () => {
		let resolveNavigation = () => {};

		navigate.mockReturnValue(new Promise<void>((resolve) => (resolveNavigation = resolve)));
		render(<QueryHistoryList />);

		fireEvent.click(screen.getByRole("button", { name: /SELECT \* FROM missing;/ }));

		expect(navigate).toHaveBeenCalledWith({ to: "/runner" });
		expect(useRunnerRequestStore.getState().request).toBeNull();

		resolveNavigation();
		await waitFor(() =>
			expect(useRunnerRequestStore.getState().request).toMatchObject({
				query: "SELECT * FROM missing;",
				run: false,
			}),
		);
	});

	it("shows the row count of a success and marks a failure", () => {
		render(<QueryHistoryList />);

		expect(screen.getByRole("button", { name: /SELECT \* FROM products;/ })).toHaveTextContent(
			"12 rows",
		);
		expect(screen.getByRole("button", { name: /SELECT \* FROM missing;/ })).toHaveTextContent(
			"Error",
		);
	});

	it("clears every entry", () => {
		render(<QueryHistoryList />);

		fireEvent.click(screen.getByRole("button", { name: "Clear history" }));

		expect(useQueryHistoryStore.getState().entries).toEqual([]);
		expect(screen.queryByRole("button", { name: /SELECT/ })).not.toBeInTheDocument();
	});
});
