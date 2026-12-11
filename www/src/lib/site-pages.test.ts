// The sitemap and llms.txt list SITE_PAGES. Fails when a docs page is missing from it, as /docs/docker
// was while the sitemap listed the docs pages by hand.
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { SITE_PAGES } from "./site-pages";

const docsPaths = readdirSync(new URL("../../content/docs", import.meta.url), {
	recursive: true,
	encoding: "utf8",
})
	.filter((file) => file.endsWith(".mdx"))
	.map((file) => `/docs/${file.replace(/\.mdx$/, "")}`.replace(/\/index$/, ""));

it("lists every docs page", () => {
	// Guards the scan itself: with no pages found, the check below passes vacuously.
	expect(docsPaths).not.toEqual([]);
	expect(SITE_PAGES.map(({ path }) => path)).toEqual(expect.arrayContaining(docsPaths));
});
