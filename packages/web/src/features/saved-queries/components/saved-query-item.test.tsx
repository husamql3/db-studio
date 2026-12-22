import { Toaster } from "@db-studio/ui/sonner";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useQueriesStore } from "../stores/queries.store";
import { SavedQueryItem } from "./saved-query-item";

/*
 * Failure modes:
 * - Removing a query from the favorites says it was favorited.
 */

const renderItem = () => {
	const routeTree = createRootRoute({
		component: () => (
			<>
				<SavedQueryItem id="q1" />
				<Toaster />
			</>
		),
	});

	render(
		<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory() })} />,
	);
};

describe("SavedQueryItem favorites", () => {
	beforeEach(() => {
		useQueriesStore.setState({
			folders: [],
			queries: [{ id: "q1", name: "Top customers", query: "SELECT 1", isFavorite: true }],
		});
	});

	it("says the query was unfavorited when it leaves the favorites", async () => {
		renderItem();

		fireEvent.contextMenu(await screen.findByText("Top customers"));
		await userEvent.click(
			await screen.findByRole("menuitem", { name: "Remove from favorites" }),
		);

		expect(await screen.findByText("Query unfavorited")).toBeInTheDocument();
		fireEvent.contextMenu(screen.getByText("Top customers"));
		expect(
			await screen.findByRole("menuitem", { name: "Add to favorites" }),
		).toBeInTheDocument();
	});
});
