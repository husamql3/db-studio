import type { FilterType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../tests/api";
import { column } from "../../tests/column";
import { FilterPopup } from "./filter-popup";

beforeEach(() => {
	useDatabaseStore.setState({ selectedDatabase: "shop" });
	fakeServer({
		"GET /tables/people/columns": { data: { data: [column("name"), column("city")] } },
	});
});

const renderPopup = (filters: FilterType[], variant?: "toolbar" | "sheet") => {
	const onApply = vi.fn();
	render(
		<QueryClientProvider client={new QueryClient()}>
			<FilterPopup
				tableName="people"
				schemaName={undefined}
				filters={filters}
				onApply={onApply}
				variant={variant}
			/>
		</QueryClientProvider>,
	);

	return { onApply };
};

describe("FilterPopup", () => {
	it("opens on an empty row and applies it when Enter is pressed in the value", async () => {
		const user = userEvent.setup();
		const { onApply } = renderPopup([]);

		await user.click(screen.getByRole("button", { name: "Filter table data" }));
		await user.type(await screen.findByLabelText("Filter value"), "Ada{Enter}");

		expect(onApply).toHaveBeenCalledWith([
			{ columnName: "name", operator: "=", value: "Ada" },
		]);
	});

	it("shows how many filters are active on the toolbar trigger", () => {
		renderPopup([
			{ columnName: "name", operator: "=", value: "Ada" },
			{ columnName: "city", operator: "=", value: "London" },
		]);

		const trigger = screen.getByRole("button", { name: "Filter table data (2 active)" });

		expect(trigger).toHaveTextContent("2");
		expect(trigger).toHaveAttribute("data-active", "true");
	});

	it("opens on the applied filters without adding an empty row", async () => {
		const user = userEvent.setup();
		renderPopup([{ columnName: "city", operator: "=", value: "London" }]);

		await user.click(screen.getByRole("button", { name: "Filter table data (1 active)" }));

		const values = await screen.findAllByLabelText("Filter value");
		expect(values.map((input) => (input as HTMLInputElement).value)).toEqual(["London"]);
	});
});
