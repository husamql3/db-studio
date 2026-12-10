import { describe, expect, it } from "vitest";
import { source } from "@/lib/source";
import { docsMarkdown } from "./docs";

// Fails when a docs page's Markdown keeps MDX source: a value from code printed as its `{expression}`,
// or a component written out as JSX because MARKDOWN_COMPONENTS has no Markdown version of it.
describe("docs Markdown", () => {
	it.each(source.getPages().map(({ url }) => url))("%s has no unrendered MDX", async (url) => {
		const markdown = await docsMarkdown(url);
		const prose = markdown?.replace(/^```[^]*?^```/gm, "");

		expect(prose).toBeTruthy();
		expect(prose).not.toMatch(/<[A-Z]|\{[A-Za-z_]/);
	});
});
