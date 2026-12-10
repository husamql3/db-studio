import { flattenTree } from "fumadocs-core/page-tree";
import { changelog } from "@/lib/content/changelog";
import { ENGINE_PAGES } from "@/lib/content/engines";
import { LANDING } from "@/lib/content/landing";
import { source } from "@/lib/source";

/** `lastmod` is the date the page's content last changed, for the sitemap; bump it with substantive edits. */
type SitePage = { path: string; title: string; description: string; lastmod: string };

/** The pages that are neither docs nor engine landing pages. */
export const PAGES = {
	home: { path: "/", title: "Home", description: LANDING.intro, lastmod: "2026-10-08" },
	roadmap: {
		path: "/roadmap",
		title: "Roadmap",
		description:
			"What's shipped, in progress, and planned for db-studio: database support, table editing, query tools, and more.",
		lastmod: "2026-10-11",
	},
	changelog: {
		path: "/changelog",
		title: "Changelog",
		description: "Release notes for db-studio: new features, improvements, and bug fixes.",
		lastmod: changelog[0].date,
	},
} satisfies Record<string, SitePage>;

// Docs pages in sidebar order, then the ones the sidebar leaves out.
const sidebar = flattenTree(source.pageTree.children).map(({ url }) => url);

const docsPages = source
	.getPages()
	.sort(
		(a, b) =>
			(sidebar.indexOf(a.url) + 1 || Infinity) - (sidebar.indexOf(b.url) + 1 || Infinity),
	);

/** Every public page, for the sitemap and llms.txt. */
export const SITE_PAGES: SitePage[] = [
	...Object.values(PAGES),
	...docsPages.map(({ url, data }) => ({
		path: url,
		title: data.title,
		description: data.description ?? "",
		lastmod: data.lastmod,
	})),
	...ENGINE_PAGES.map(({ path, name, description, lastmod }) => ({
		path,
		title: `${name} GUI`,
		description,
		lastmod,
	})),
];
