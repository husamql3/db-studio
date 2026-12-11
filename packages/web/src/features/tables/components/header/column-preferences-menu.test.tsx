import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../../tests/api";
import { column } from "../../../../../tests/column";
import { connectTo } from "../../../../../tests/connection";
import { ColumnPreferencesMenu } from "./column-preferences-menu";

/*
 * Failure mode: with the list narrowed by a search, a move counts positions in the shown rows
 * and applies them to the full list, so it moves another column or to another place.
 */

const shownOrder = () =>
	screen
		.getAllByRole("button", { name: /^Reorder / })
		.map((handle) => handle.getAttribute("aria-label"));

beforeEach(() => {
	connectTo("pg");
	useDatabaseStore.setState({ selectedDatabase: "dbstudio" });
	fakeServer({
		"GET /tables/users/columns": {
			data: {
				data: [
					column("id", { isPrimaryKey: true, isNullable: false }),
					column("name"),
					column("email"),
				],
			},
		},
	});
});

describe("ColumnPreferencesMenu", () => {
	it("moves a column among the shown ones while a search narrows the list", async () => {
		render(
			<QueryClientProvider client={new QueryClient()}>
				<ColumnPreferencesMenu
					tableName="users"
					schemaName={undefined}
				/>
			</QueryClientProvider>,
		);

		fireEvent.click(await screen.findByRole("button", { name: "Manage columns" }));
		const search = await screen.findByLabelText("Search columns");
		await screen.findByRole("button", { name: "Reorder email" });

		// "m" hides id and shows name, then email.
		fireEvent.change(search, { target: { value: "m" } });
		fireEvent.keyDown(screen.getByRole("button", { name: "Reorder email" }), {
			key: "ArrowUp",
		});
		fireEvent.change(search, { target: { value: "" } });

		await waitFor(() =>
			expect(shownOrder()).toEqual(["Reorder id", "Reorder email", "Reorder name"]),
		);
	});
});
