import { describe, expect, it } from "vitest";
import { sectionLink, SECTIONS } from "./sections";

const section = (id: (typeof SECTIONS)[number]["id"]) => {
	const found = SECTIONS.find((entry) => entry.id === id);

	if (!found) throw new Error(`no section ${id}`);

	return found;
};

describe("section links", () => {
	const openTable = { tableName: "orders", schemaName: "sales" };

	it("keep the open table when moving between its views", () => {
		expect(sectionLink(section("indexes"), openTable)).toMatchObject({
			to: "/indexes/$table",
			params: { table: "orders" },
			search: { tableSchema: "sales" },
		});
	});

	it("open a section's own page elsewhere, or when no table is open", () => {
		expect(sectionLink(section("runner"), openTable)).toEqual({ to: "/runner" });
		expect(sectionLink(section("schema"), undefined)).toEqual({ to: "/schema" });
	});
});
