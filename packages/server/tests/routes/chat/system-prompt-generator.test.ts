import type { DatabaseSchema } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { generateSystemPrompt } from "@/routes/chat/system-prompt-generator.js";

// Failure modes:
// 1. The open table never reaches the prompt, so "this table" means nothing to the model.
// 2. With schema sharing off, the open table's name or filtered columns still leak into the prompt.
// 3. A schema-less engine's table is named with a stray "undefined." prefix.
const schema: DatabaseSchema = {
	dbType: "pg",
	tables: [
		{
			name: "public.contributors",
			columns: [{ name: "email", type: "text", nullable: false }],
		},
	],
	relationships: [],
};

const view = {
	activeTable: "contributors",
	activeSchema: "public",
	activeFilterColumns: ["email", "is_active"],
};

describe("generateSystemPrompt current view", () => {
	it("names the open table and its filtered columns when the schema is shared", () => {
		const prompt = generateSystemPrompt(schema, view);

		expect(prompt).toContain("**Current View:**");
		expect(prompt).toContain("`public.contributors`");
		expect(prompt).toContain("email, is_active");
	});

	it("leaves the open table out when the user chose not to share the schema", () => {
		const prompt = generateSystemPrompt(null, view);

		expect(prompt).not.toContain("Current View");
		expect(prompt).not.toContain("contributors");
		expect(prompt).not.toContain("is_active");
	});

	it("names a table without a schema by its bare name", () => {
		const prompt = generateSystemPrompt(
			{ ...schema, dbType: "sqlite" },
			{ activeTable: "notes" },
		);

		expect(prompt).toContain("`notes`");
		expect(prompt).not.toContain("undefined");
	});

	it("adds no Current View section when no table is open", () => {
		expect(generateSystemPrompt(schema, {})).not.toContain("Current View");
	});
});
