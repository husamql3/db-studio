import type { FilterType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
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

const chooseOperator = async (name: string) => {
	fireEvent.keyDown(await screen.findByRole("combobox", { name: "Filter operator" }), {
		key: "Enter",
	});
	fireEvent.click(await screen.findByRole("option", { name }));
};

// Failure modes: a value-less `is null` is dropped on Apply as an empty filter; a value typed
// before switching to `is null` is sent with it; LIKE gives no hint that it needs `%`; a saved
// `is` filter opens with a blank operator once `is` leaves the menu.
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
	});

	it("opens on the applied filters without adding an empty row", async () => {
		const user = userEvent.setup();
		renderPopup([{ columnName: "city", operator: "=", value: "London" }]);

		await user.click(screen.getByRole("button", { name: "Filter table data (1 active)" }));

		const values = await screen.findAllByLabelText<HTMLInputElement>("Filter value");
		expect(values.map((input) => input.value)).toEqual(["London"]);
	});

	it("applies is null without a value, hiding the value input", async () => {
		const user = userEvent.setup();
		const { onApply } = renderPopup([]);

		await user.click(screen.getByRole("button", { name: "Filter table data" }));
		await user.type(await screen.findByLabelText("Filter value"), "Ada");
		await chooseOperator("is null");

		expect(screen.queryByLabelText("Filter value")).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Apply" }));

		expect(onApply).toHaveBeenCalledWith([
			{ columnName: "name", operator: "is null", value: "" },
		]);
	});

	it("still drops a row whose operator needs a value and has none", async () => {
		const user = userEvent.setup();
		const { onApply } = renderPopup([]);

		await user.click(screen.getByRole("button", { name: "Filter table data" }));
		await chooseOperator("contains");
		await user.click(screen.getByRole("button", { name: "Apply" }));

		expect(onApply).toHaveBeenCalledWith([]);
	});

	it("hints at LIKE's % wildcard", async () => {
		const user = userEvent.setup();
		renderPopup([]);

		await user.click(screen.getByRole("button", { name: "Filter table data" }));
		expect(await screen.findByLabelText("Filter value")).toHaveAttribute(
			"placeholder",
			"Value",
		);
		await chooseOperator("ilike");

		expect(screen.getByLabelText("Filter value")).toHaveAttribute("placeholder", "%pattern%");
	});

	it("opens a saved is filter with its operator shown", async () => {
		const user = userEvent.setup();
		renderPopup([{ columnName: "city", operator: "is", value: "null" }]);

		await user.click(screen.getByRole("button", { name: "Filter table data (1 active)" }));

		expect(await screen.findByRole("combobox", { name: "Filter operator" })).toHaveTextContent(
			/^is$/,
		);
	});
});
