import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useQueriesStore } from "../stores/queries.store";
import { SavedQueriesSidebar } from "./saved-queries-sidebar";

/*
 * Failure mode: spaces around the search text count, so a lone space finds no query.
 */

const renderSidebar = () => {
	const routeTree = createRootRoute({ component: SavedQueriesSidebar });

	render(
		<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory() })} />,
	);
};

describe("SavedQueriesSidebar", () => {
	beforeEach(() => {
		useQueriesStore.setState({
			folders: [],
			queries: [{ id: "q1", name: "monthly_revenue", query: "SELECT 1", isFavorite: false }],
		});
	});

	it("ignores spaces around the search text", async () => {
		const user = userEvent.setup();
		renderSidebar();

		await user.type(await screen.findByPlaceholderText("Search queries"), " revenue ");

		expect(screen.getByText("monthly_revenue")).toBeInTheDocument();
		expect(screen.queryByText(/No queries found/)).not.toBeInTheDocument();
	});
});
