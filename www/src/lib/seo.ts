import { SITE } from "@/lib/site";

/**
 * Per-route head tags: a "<page> | db-studio" title, the description, canonical URL, and
 * matching Open Graph overrides. Root-level tags are deduped by name/property, so these win
 * over the defaults in __root.tsx.
 */
export const seoHead = (page: { title: string; description?: string; path: string }) => {
	const title = `${page.title} | ${SITE.name}`;
	const { description } = page;
	const url = new URL(page.path, SITE.url).href;

	return {
		meta: [
			{ title },
			...(description ? [{ name: "description", content: description }] : []),
			{ property: "og:title", content: title },
			...(description ? [{ property: "og:description", content: description }] : []),
			{ property: "og:url", content: url },
		],
		links: [{ rel: "canonical", href: url }],
	};
};
