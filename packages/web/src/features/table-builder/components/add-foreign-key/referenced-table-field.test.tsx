import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../../tests/api";
import { connectTo } from "../../../../../tests/connection";
import { TableBuilderOverlay } from "../../screens/table-builder-overlay";

/*
 * Failure modes:
 * - The new table's foreign key can name only a table its bare name reaches (CREATE TABLE
 *   names it without a schema), yet the picker offers another schema's same-named table and
 *   then references the default schema's one.
 */

describe("ReferencedTableField", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		useOverlayStore.setState({ openOverlays: ["table-builder.create-table"] });
	});

	it("offers only the tables a bare name reaches", async () => {
		fakeServer({
			"GET /tables": {
				data: {
					data: [
						{ schemaName: "public", tableName: "orders", rowCount: 0 },
						{ schemaName: "sales", tableName: "orders", rowCount: 0 },
						{ schemaName: "sales", tableName: "invoices", rowCount: 0 },
						{ schemaName: "public", tableName: "users", rowCount: 0 },
					],
				},
			},
		});

		render(
			<QueryClientProvider client={new QueryClient()}>
				<TooltipProvider>
					<TableBuilderOverlay />
				</TooltipProvider>
			</QueryClientProvider>,
		);

		const user = userEvent.setup();
		await user.click(await screen.findByRole("button", { name: "Add foreign key" }));

		const picker = await screen.findByRole("combobox", {
			name: "Select a table to reference to",
		});

		await waitFor(() => expect(picker).toBeEnabled());
		await user.click(picker);

		expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(
			["orders", "users"],
		);
	});
});
