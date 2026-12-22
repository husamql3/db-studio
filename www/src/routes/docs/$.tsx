import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import browserCollections from "fumadocs-mdx:collections/browser";
import { Accordions } from "fumadocs-ui/components/accordion";
import { Callout } from "fumadocs-ui/components/callout";
import { Card, Cards } from "fumadocs-ui/components/card";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { FaXTwitter } from "react-icons/fa6";
import { Accordion } from "@/components/accordion";
import { DOCS_COMPONENTS } from "@/components/docs-components";
import { Wordmark } from "@/components/header";
import { seoHead } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { source } from "@/lib/source";

export const Route = createFileRoute("/docs/$")({
	component: Page,
	loader: async ({ params }) => {
		const slugs = params._splat?.split("/") ?? [];
		const data = await serverLoader({ data: slugs });
		await clientLoader.preload(data.file);

		return data;
	},
	head: ({ loaderData }) => (loaderData ? seoHead(loaderData) : {}),
});

const serverLoader = createServerFn({
	method: "GET",
})
	.validator((slugs: string[]) => slugs)
	.handler(async ({ data: slugs }) => {
		const page = source.getPage(slugs);

		if (!page) throw notFound();

		return {
			file: page.path,
			path: page.url,
			title: page.data.title,
			description: page.data.description,
			pageTree: await source.serializePageTree(source.getPageTree()),
		};
	});

// Props default to `undefined`, which makes `getComponent()` unrenderable as <Content />.
const clientLoader = browserCollections.docs.createClientLoader<Record<string, never>>({
	component({ toc, frontmatter, default: MDX }) {
		return (
			<DocsPage toc={toc}>
				<DocsTitle>{frontmatter.title}</DocsTitle>
				<DocsDescription>{frontmatter.description}</DocsDescription>
				<DocsBody>
					<MDX
						components={{
							...defaultMdxComponents,
							Cards,
							Card,
							Callout,
							Accordions,
							Accordion,
							...DOCS_COMPONENTS,
						}}
					/>
				</DocsBody>
			</DocsPage>
		);
	},
});

function Page() {
	const data = Route.useLoaderData();
	const { pageTree } = useFumadocsLoader(data);
	const Content = clientLoader.getComponent(data.file);

	return (
		<DocsLayout
			// Fumadocs wraps the title in its own link to `url`, so the title must not be a link.
			nav={{ title: <Wordmark />, url: "/" }}
			themeSwitch={{ enabled: false }}
			links={[
				{
					type: "icon",
					icon: <FaXTwitter className="size-4" />,
					text: "X",
					url: SITE.x,
					external: true,
				},
			]}
			githubUrl={SITE.github}
			tree={pageTree}
			containerProps={{ className: "[--fd-layout-width:100vw]" }}
		>
			<Content />
		</DocsLayout>
	);
}
