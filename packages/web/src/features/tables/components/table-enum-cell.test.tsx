import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GridCell } from "../../../../tests/cell";
import { column } from "../../../../tests/column";

const renderEnumCell = (isNullable: boolean) =>
	render(
		<GridCell
			column={column("status", {
				dataType: "enum",
				dataTypeLabel: "enum",
				enumValues: ["open", "closed"],
				isNullable,
			})}
			row={{ id: 1, status: "open" }}
		/>,
	);

describe("TableEnumCell", () => {
	it("offers no NULL for a NOT NULL column", () => {
		renderEnumCell(false);

		expect(screen.getByRole("option", { name: "closed" })).toBeInTheDocument();
		expect(screen.queryByRole("option", { name: "NULL" })).toBeNull();
	});

	it("offers NULL for a nullable column", () => {
		renderEnumCell(true);

		expect(screen.getByRole("option", { name: "NULL" })).toBeInTheDocument();
	});
});
