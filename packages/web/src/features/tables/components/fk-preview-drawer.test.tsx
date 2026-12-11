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
 */

describe("FkPreviewDrawer", () => {
	beforeEach(() => {
		connectTo("pg");
		giveElementsAViewport();
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	it("shows a JSON cell as its JSON text", async () => {
		fakeServer({
			"GET /tables/customers/columns": {
				data: {
					data: [
						column("id", { dataType: "number", dataTypeLabel: "int", isPrimaryKey: true }),
						column("profile", { dataType: "json", dataTypeLabel: "jsonb" }),
						column("tags", { dataType: "array", dataTypeLabel: "array" }),
					],
				},
			},
			"GET /tables/customers/data": {
				data: {
					data: {
						data: [{ id: 7, profile: { tier: "gold" }, tags: ["a", "b"] }],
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
	});
});
