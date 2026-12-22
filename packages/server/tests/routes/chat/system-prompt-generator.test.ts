import { describe, expect, it } from "vitest";
import { NO_SCHEMA_PROMPT, schemaPrompt } from "@/routes/chat/system-prompt-generator.js";

// Failure modes:
// 1. The open table never reaches the prompt, so "this table" means nothing to the model.
// 2. A schema-less engine's table is named with a stray "undefined." prefix.
// 3. A Current View section appears with no table open.
// (With schema sharing off, the chat route sends NO_SCHEMA_PROMPT, which takes no view: see
// chat.routes.test.ts.)
const adapter = { getTablesList: async () => [], getTableColumns: async () => [] };

const promptOf = (dbType: "pg" | "sqlite", view: Parameters<typeof schemaPrompt>[2]) =>
	schemaPrompt({ connection: { dbType }, adapter }, "db", view);

describe("schemaPrompt current view", () => {
	it("names the open table and its filtered columns", async () => {
		const prompt = await promptOf("pg", {
			activeTable: "contributors",
			activeSchema: "public",
			activeFilterColumns: ["email", "is_active"],
		});

		expect(prompt).toContain("**Current View:**");
		expect(prompt).toContain("`public.contributors`");
		expect(prompt).toContain("email, is_active");
	});

	it("names a table without a schema by its bare name", async () => {
		const prompt = await promptOf("sqlite", { activeTable: "notes" });

		expect(prompt).toContain("`notes`");
		expect(prompt).not.toContain("undefined");
	});

	it("adds no Current View section when no table is open", async () => {
		expect(await promptOf("pg", {})).not.toContain("Current View");
		expect(NO_SCHEMA_PROMPT).not.toContain("Current View");
	});
});
