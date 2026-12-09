import { describe, expect, it } from "vitest";
import {
	clickhouseFilters,
	clickhousePlaceholder,
} from "@/adapters/clickhouse/clickhouse.query-builder.js";
import { buildFilterConditions, createBinds } from "@/adapters/sql-filters.js";

describe("ClickHouse filters", () => {
	// ClickHouse's LIKE has no ESCAPE clause (a syntax error there); a backslash always escapes.
	it("escapes contains with backslashes and no ESCAPE clause", () => {
		const { values, bind } = createBinds(clickhousePlaceholder);
		expect(
			buildFilterConditions(
				[
					{ columnName: "path", operator: "contains", value: "50%_\\!" },
					{ columnName: "path", operator: "is null", value: "" },
				],
				bind,
				clickhouseFilters,
			),
		).toEqual(["toString(`path`) ILIKE {p0:String}", "`path` IS NULL"]);
		expect(values).toEqual(["%50\\%\\_\\\\!%"]);
	});
});
