/**
 * Failure modes: a list names its tables or routines differently from the sidebar, or offers a
 * schema dropdown on an engine that has none.
 */
import type { DatabaseTypeSchema } from "@db-studio/shared/types";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CONSTANTS } from "@/utils/constants";
import { connectTo } from "../../tests/connection";
import { useSchemaChoice } from "./use-schema-choice";

const choiceFor = (
	dbType: DatabaseTypeSchema,
	schemaNames: (string | undefined)[],
	selected: string = CONSTANTS.ALL_SCHEMAS,
) => {
	connectTo(dbType);
	const list = schemaNames.map((schemaName) => ({ schemaName }));

	return renderHook(() => useSchemaChoice(list, selected)).result.current;
};

describe("useSchemaChoice", () => {
	it("names other schemas but not the engine's default one", () => {
		const { schemaPrefix } = choiceFor("pg", ["public", "sales"]);

		expect(schemaPrefix("sales")).toBe("sales.");
		expect(schemaPrefix("public")).toBeUndefined();
	});

	it("names no schema in a list that holds one, even without a default schema", () => {
		expect(choiceFor("duckdb", ["main"]).schemaPrefix("main")).toBeUndefined();
		expect(choiceFor("duckdb", ["main", "staging"]).schemaPrefix("main")).toBe("main.");
	});

	it("names no schema once the dropdown narrows the list to one", () => {
		const { schema, schemaPrefix } = choiceFor("pg", ["public", "sales"], "sales");

		expect(schema).toBe("sales");
		expect(schemaPrefix("sales")).toBeUndefined();
	});

	it("offers a dropdown only where the engine has a schema selector", () => {
		expect(choiceFor("pg", ["public", "sales"]).showDropdown).toBe(true);
		expect(choiceFor("mssql", ["dbo", "sales"]).showDropdown).toBe(false);
		expect(choiceFor("mssql", ["dbo", "sales"], "sales").schema).toBe(CONSTANTS.ALL_SCHEMAS);
	});
});
