/**
 * The engine table feeds the homepage logo grid, the landing and llms.txt engine lists, and links
 * to /docs/databases#<anchor>. Ways it can go wrong:
 * - a database the docs cover has no entry, so the homepage shows no logo for it and the lists
 *   omit it (Redis and Cloudflare D1 had sections but no logo);
 * - an entry's name differs from its docs heading, so its link lands on the top of the page
 *   instead of its section.
 */
import { readFileSync } from "node:fs";
import { slug } from "github-slugger";
import { expect, it } from "vitest";
import { PRODUCTS } from "./engines";

const docsHeadings = [
	...readFileSync(
		new URL("../../../content/docs/databases.mdx", import.meta.url),
		"utf8",
	).matchAll(/^## (.+)$/gm),
].map(([, heading]) => heading);

it("has one entry per database section on /docs/databases, linking to its anchor", () => {
	expect(
		PRODUCTS.map(({ name, slug }) => ({ name, slug })).sort((a, b) =>
			a.name.localeCompare(b.name),
		),
	).toEqual(
		docsHeadings
			.map((name) => ({ name, slug: slug(name) }))
			.sort((a, b) => a.name.localeCompare(b.name)),
	);
});
