import type { FilterType } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import {
	buildMssqlColumnDefinition,
	buildOrderByClause,
	formatMssqlDefaultValue,
	mapColumnTypeToMssql,
	mssqlFilters,
	quoteMssqlIdent,
} from "@/adapters/mssql/mssql.query-builder.js";
import { buildFilterConditions, createBinds, whereSql } from "@/adapters/sql-filters.js";

/** Filters after `startIdx` values already bound, as the data query binds them. */
const buildWhereClause = (filters: FilterType[], startIdx: number) => {
	const { values, bind } = createBinds((n) => `@p${startIdx + n - 1}`);
	const clause = whereSql(buildFilterConditions(filters, bind, mssqlFilters));

	return { clause, values, nextIdx: startIdx + values.length };
};

describe("MSSQL query builder", () => {
	// An unescaped ] in a name would end the identifier and let the rest run as SQL.
	it("escapes closing brackets in identifiers by doubling them", () => {
		expect(quoteMssqlIdent("we]ird")).toBe("[we]]ird]");
	});

	it("builds WHERE clauses with bracket identifiers and named params", () => {
		const result = buildWhereClause(
			[
				{ columnName: "status", operator: "=", value: "active" },
				{ columnName: "age", operator: "<", value: "50" },
				{ columnName: "age", operator: ">=", value: "18" },
				{ columnName: "name", operator: "like", value: "%ada%" },
				{ columnName: "name", operator: "not ilike", value: "%bot%" },
				{ columnName: "kind", operator: "is", value: "user" },
				{ columnName: "archived", operator: "is not", value: "true" },
				{ columnName: "deleted_at", operator: "is", value: "null" },
			],
			2,
		);

		expect(result.clause).toContain("[status] = @p2");
		expect(result.clause).toContain("[age] < @p3");
		expect(result.clause).toContain("[age] >= @p4");
		expect(result.clause).toContain("[name] LIKE @p5");
		expect(result.clause).toContain("[name] NOT LIKE @p6");
		expect(result.clause).toContain("[kind] = @p7");
		expect(result.clause).toContain("[archived] != @p8");
		expect(result.clause).toContain("[deleted_at] IS NULL");
		expect(result.values).toEqual(["active", "50", "18", "%ada%", "%bot%", "user", "true"]);
		expect(result.nextIdx).toBe(9);
		expect(
			buildWhereClause([{ columnName: "x", operator: "unknown", value: "1" }], 3),
		).toEqual({
			clause: "",
			values: [],
			nextIdx: 3,
		});
		expect(buildWhereClause([], 2)).toEqual({ clause: "", values: [], nextIdx: 2 });
	});

	// SQL Server's LIKE also reads `[...]` as a character class, so `[` must be escaped too.
	it("escapes brackets and wildcards in contains", () => {
		expect(
			buildWhereClause([{ columnName: "code", operator: "contains", value: "[A]%_" }], 0),
		).toEqual({
			clause: "WHERE [code] LIKE @p0 ESCAPE '!'",
			values: ["%![A]!%!_%"],
			nextIdx: 1,
		});
	});

	it("maps portable column definitions to MSSQL syntax", () => {
		expect(mapColumnTypeToMssql("serial", false)).toBe("INT IDENTITY(1,1)");
		expect(mapColumnTypeToMssql("bigserial", false)).toBe("BIGINT IDENTITY(1,1)");
		expect(mapColumnTypeToMssql("int2", false)).toBe("SMALLINT");
		expect(mapColumnTypeToMssql("double precision", false)).toBe("FLOAT");
		expect(mapColumnTypeToMssql("boolean", false)).toBe("BIT");
		expect(mapColumnTypeToMssql("uuid", false)).toBe("UNIQUEIDENTIFIER");
		expect(mapColumnTypeToMssql("jsonb", false)).toBe("NVARCHAR(MAX)");
		expect(mapColumnTypeToMssql("bytea", false)).toBe("VARBINARY(MAX)");
		expect(mapColumnTypeToMssql("custom_type", false)).toBe("CUSTOM_TYPE");
		expect(mapColumnTypeToMssql("text", true)).toBe("NVARCHAR(MAX)");
		expect(formatMssqlDefaultValue("newid()", "INT")).toBeNull();
		expect(formatMssqlDefaultValue("newid()", "UNIQUEIDENTIFIER")).toBe("NEWID()");
		expect(formatMssqlDefaultValue("getdate()", "DATETIME2")).toBe("GETDATE()");
		expect(formatMssqlDefaultValue("current_timestamp()", "DATETIME2")).toBe("GETDATE()");
		expect(formatMssqlDefaultValue("lower('A')", "NVARCHAR(MAX)")).toBe("lower('A')");
		expect(formatMssqlDefaultValue("null", "NVARCHAR(MAX)")).toBe("NULL");
		expect(formatMssqlDefaultValue("true", "BIT")).toBe("1");
		expect(formatMssqlDefaultValue("false", "BIT")).toBe("0");
		expect(
			buildMssqlColumnDefinition(
				{
					columnName: "email",
					columnType: "varchar",
					isNullable: false,
					isUnique: true,
					defaultValue: "'n/a'",
				},
				{ inlineKey: false, inlineUnique: true },
			),
		).toBe("[email] VARCHAR(255) NOT NULL DEFAULT 'n/a' UNIQUE");
		expect(
			buildMssqlColumnDefinition(
				{
					columnName: "id",
					columnType: "int",
					isPrimaryKey: true,
					isIdentity: true,
				},
				{ inlineKey: true, inlineUnique: false },
			),
		).toBe("[id] INT IDENTITY(1,1) PRIMARY KEY");
	});
});

// Paging and live polling need a total order. Failure modes: a composite key loses a column or
// its order, a key column already in the sort is repeated (SQL Server rejects duplicate ORDER BY
// columns), tie-breakers ignore the sort direction, and a keyless unsorted table emits no ORDER BY
// (OFFSET/FETCH requires one).
describe("MSSQL buildOrderByClause", () => {
	it("orders an unsorted table by every key column in key order", () => {
		expect(buildOrderByClause([], "asc", ["tenant_id", "id"])).toBe(
			"ORDER BY [tenant_id] ASC, [id] ASC",
		);
	});

	it("breaks sort ties by key in the sort's direction", () => {
		expect(
			buildOrderByClause([{ columnName: "created_at", direction: "desc" }], "asc", ["id"]),
		).toBe("ORDER BY [created_at] DESC, [id] DESC");
		expect(buildOrderByClause([], "desc", ["id"])).toBe("ORDER BY [id] DESC");
	});

	it("does not repeat a key column that is already sorted", () => {
		expect(buildOrderByClause([{ columnName: "id", direction: "desc" }], "asc", ["id"])).toBe(
			"ORDER BY [id] DESC",
		);
		expect(
			buildOrderByClause([{ columnName: "id", direction: "desc" }], "asc", ["id", "sku"]),
		).toBe("ORDER BY [id] DESC, [sku] DESC");
	});

	it("falls back to a no-op ORDER BY for an unsorted keyless table", () => {
		expect(buildOrderByClause([], "asc", [])).toBe("ORDER BY (SELECT NULL)");
	});
});
