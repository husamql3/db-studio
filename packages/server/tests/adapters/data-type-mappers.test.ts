import { DATA_TYPE_OF_LABEL } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { standardizeClickhouseDataTypeLabel } from "@/adapters/clickhouse/clickhouse.query-builder.js";
import { standardizeDuckdbDataTypeLabel } from "@/adapters/duckdb/duckdb.query-builder.js";
import { standardizeMssqlDataTypeLabel } from "@/adapters/mssql/mssql.query-builder.js";
import { standardizeMysqlDataTypeLabel } from "@/adapters/mysql/mysql.query-builder.js";
import { standardizeDataTypeLabel } from "@/adapters/pg/pg.query-builder.js";
import { standardizeSqliteDataTypeLabel } from "@/adapters/sqlite/sqlite.query-builder.js";

// The variant a column type maps to picks the grid's editor. Ways it can fail:
// - a time-of-day or YEAR column gets the date variant, whose calendar editor cannot hold
//   its value and stages a full date instead
// - a PostgreSQL array column (`ARRAY` in information_schema) gets the date variant
// - fixing the time rule by prefix also catches timestamp types, which must stay dates
const cell = (label: keyof typeof DATA_TYPE_OF_LABEL) => DATA_TYPE_OF_LABEL[label];

describe("column type to cell variant", () => {
	it("keeps time-of-day and YEAR columns out of the date editor", () => {
		expect(cell(standardizeDataTypeLabel("time without time zone"))).toBe("text");
		expect(cell(standardizeDataTypeLabel("time(3)"))).toBe("text");
		expect(cell(standardizeMysqlDataTypeLabel("time", "time"))).toBe("text");
		expect(cell(standardizeMysqlDataTypeLabel("year", "year"))).toBe("text");
		expect(cell(standardizeMssqlDataTypeLabel("time"))).toBe("text");
		expect(cell(standardizeSqliteDataTypeLabel("TIME"))).toBe("text");
		expect(cell(standardizeDuckdbDataTypeLabel("TIME"))).toBe("text");
		expect(cell(standardizeDuckdbDataTypeLabel("TIME WITH TIME ZONE"))).toBe("text");
		expect(cell(standardizeClickhouseDataTypeLabel("Time"))).toBe("text");
		expect(cell(standardizeClickhouseDataTypeLabel("Time64(3)"))).toBe("text");
	});

	it("maps PostgreSQL arrays to the array variant", () => {
		expect(cell(standardizeDataTypeLabel("ARRAY"))).toBe("array");
	});

	it("keeps dates and timestamps as dates", () => {
		expect(cell(standardizeDataTypeLabel("timestamp with time zone"))).toBe("date");
		expect(cell(standardizeMysqlDataTypeLabel("datetime", "datetime"))).toBe("date");
		expect(cell(standardizeMssqlDataTypeLabel("datetime2"))).toBe("date");
		expect(cell(standardizeSqliteDataTypeLabel("DATETIME"))).toBe("date");
		expect(cell(standardizeDuckdbDataTypeLabel("TIMESTAMP WITH TIME ZONE"))).toBe("date");
		expect(cell(standardizeDuckdbDataTypeLabel("TIMESTAMP_NS"))).toBe("date");
		expect(cell(standardizeClickhouseDataTypeLabel("Nullable(DateTime64(3))"))).toBe("date");
	});
});
