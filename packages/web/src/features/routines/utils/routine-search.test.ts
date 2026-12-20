import { describe, expect, it } from "vitest";
import { routineSearchSchema } from "./routine-search";

describe("routineSearchSchema", () => {
	it("reads a link's routine type, and a type no routine has as none", () => {
		expect(routineSearchSchema.parse({ type: "procedure" }).type).toBe("procedure");
		expect(routineSearchSchema.parse({ type: "trigger" }).type).toBeUndefined();
		expect(routineSearchSchema.parse({ type: "toString" }).type).toBeUndefined();
	});
});
