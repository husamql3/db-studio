import { describe, expect, it } from "vitest";
import { starterSuggestions } from "./starter-suggestions";

const FICTIONAL = /\b(users|orders|customers|products|inventory)\b/i;

describe("starterSuggestions", () => {
	it("names the database's own tables on relational engines", () => {
		const prompts = starterSuggestions("relational", ["satellites", "telemetry_readings"]);

		expect(prompts).toContain("Show the latest 10 rows from satellites");
		expect(prompts).toContain("Write a JOIN between satellites and telemetry_readings");
		expect(prompts.join("\n")).not.toMatch(FICTIONAL);
	});

	it("skips the two-table prompts when there is one table", () => {
		const prompts = starterSuggestions("relational", ["satellites"]);

		expect(prompts.join("\n")).not.toMatch(/JOIN|related/);
		expect(prompts).toContain("What columns are in satellites?");
	});

	it("talks about documents and aggregations on document engines", () => {
		const prompts = starterSuggestions("document", ["satellites", "telemetry_readings"]);

		expect(prompts).toContain("What fields do documents in satellites have?");
		expect(prompts.join("\n")).not.toMatch(/JOIN|UPDATE|columns|rows/);
	});

	it("ignores type tables and talks about keys on key-value engines", () => {
		const prompts = starterSuggestions("key-value", ["strings", "hashes"]);

		expect(prompts.join("\n")).not.toMatch(/strings|hashes|SQL|JOIN|table/i);
		expect(prompts.some((prompt) => /keys?\b/.test(prompt))).toBe(true);
	});

	it.each(["relational", "document"] as const)(
		"falls back to schema-agnostic prompts on an empty %s database",
		(dataModel) => {
			const prompts = starterSuggestions(dataModel, []);

			expect(prompts.length).toBeGreaterThan(0);
			expect(prompts.join("\n")).not.toMatch(FICTIONAL);
			expect(prompts.join("\n")).not.toMatch(/undefined/);
		},
	);
});
