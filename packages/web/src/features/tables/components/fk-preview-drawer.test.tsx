import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { connectTo } from "../../../../tests/connection";
import { giveElementsAViewport } from "../../../../tests/viewport";
import { openFkPreview } from "../stores/fk-preview.store";
import { FkPreviewDrawer } from "./fk-preview-drawer";

/*
 * Failure modes:
 * - A JSON object or array the driver parsed shows as `[object Object]` or `a,b`, not the JSON
 *   text its copy button copies.
 * - A boolean the driver sends as 0/1 (MySQL tinyint(1), SQLite) shows as 1/0, not the
 *   true/false the grid shows.
 */

describe("FkPreviewDrawer", () => {
	beforeEach(() => {
		connectTo("pg");
		giveElementsAViewport();
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	it("shows each cell as the grid does: JSON as its text, a 0/1 boolean as true/false", async () => {
		fakeServer({
			"GET /tables/customers/columns": {
				data: {
					data: [
						column("id", { dataType: "number", dataTypeLabel: "int", isPrimaryKey: true }),
						column("profile", { dataType: "json", dataTypeLabel: "jsonb" }),
						column("tags", { dataType: "array", dataTypeLabel: "array" }),
						column("active", { dataType: "boolean", dataTypeLabel: "boolean" }),
					],
				},
			},
			"GET /tables/customers/data": {
				data: {
					data: {
						data: [{ id: 7, profile: { tier: "gold" }, tags: ["a", "b"], active: 1 }],
						meta: { total: 1, nextCursor: null, prevCursor: null },
					},
				},
			},
		});

		const router = createRouter({
			routeTree: createRootRoute({ component: FkPreviewDrawer }),
		});

		render(
			<QueryClientProvider client={new QueryClient()}>
				<RouterProvider router={router} />
			</QueryClientProvider>,
		);
		openFkPreview({
			tableName: "customers",
			schemaName: undefined,
			columnName: "id",
			value: "7",
		});

		expect(await screen.findByText('{"tier":"gold"}')).toBeInTheDocument();
		expect(screen.getByText('["a","b"]')).toBeInTheDocument();
		expect(screen.queryByText("[object Object]")).not.toBeInTheDocument();
		expect(screen.getByText("true")).toBeInTheDocument();
	});
});
