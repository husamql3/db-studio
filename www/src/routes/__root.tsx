import { TanStackDevtools } from "@tanstack/react-devtools";
import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import { NotFound } from "@/components/not-found";
import { DESKTOP_OS_LIST } from "@/lib/content/desktop";
import { SITE } from "@/lib/site";
import appCss from "@/styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ title: SITE.name },
			{ name: "author", content: SITE.author.name },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ name: "description", content: SITE.description },
			{ name: "robots", content: "index, follow" },
			// Open Graph for social sharing & AI previews
			{ property: "og:title", content: SITE.name },
			{ property: "og:description", content: SITE.description },
			{ property: "og:type", content: "website" },
			{ property: "og:url", content: SITE.url },
			{ property: "og:site_name", content: SITE.name },
			{ property: "og:image", content: new URL(SITE.image.path, SITE.url).href },
			{ property: "og:image:width", content: String(SITE.image.width) },
			{ property: "og:image:height", content: String(SITE.image.height) },
			{ property: "og:image:alt", content: `${SITE.name} | ${SITE.slogan}` },
			{ name: "twitter:card", content: "summary_large_image" },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			{ rel: "manifest", href: "/manifest.json" },
			{ rel: "icon", href: "/favicon.ico" },
			{ rel: "sitemap", href: "/sitemap.xml" },
		],
	}),
	shellComponent: RootDocument,
	notFoundComponent: () => <NotFound />,
});

const structuredData = JSON.stringify({
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "WebSite",
			"@id": `${SITE.url}/#website`,
			url: SITE.url,
			name: SITE.name,
			description: SITE.description,
			publisher: { "@id": `${SITE.url}/#organization` },
		},
		{
			"@type": "Organization",
			"@id": `${SITE.url}/#organization`,
			name: SITE.name,
			url: SITE.url,
			logo: `${SITE.url}/logo.png`,
			sameAs: [SITE.x, SITE.github],
		},
		{
			"@type": "SoftwareApplication",
			"@id": `${SITE.url}/#software`,
			name: SITE.name,
			description: SITE.description,
			url: SITE.url,
			applicationCategory: "DeveloperApplication",
			operatingSystem: DESKTOP_OS_LIST,
			offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
			softwareHelp: { "@type": "CreativeWork", url: `${SITE.url}/docs` },
			publisher: { "@id": `${SITE.url}/#organization` },
		},
	],
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html
			lang="en"
			className="scheme-only-dark"
		>
			<head>
				<HeadContent />
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: structuredData }}
				/>
			</head>
			<body className="dark">
				<RootProvider>{children}</RootProvider>

				<TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
					]}
				/>
				<Scripts />
				<script
					src="/google-analytics.js"
					async
				/>
			</body>
		</html>
	);
}
