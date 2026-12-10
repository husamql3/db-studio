import { createFileRoute } from "@tanstack/react-router";
import { FEATURES } from "@/components/features";
import { PRODUCTS } from "@/lib/content/engines";
import { INSTALL_COMMANDS } from "@/lib/content/install-commands";
import { LANDING } from "@/lib/content/landing";
import { SITE } from "@/lib/site";
import { SITE_PAGES } from "@/lib/site-pages";

// The site index for LLMs, in the llmstxt.org format.
const llms = `# ${SITE.name}

> ${SITE.slogan}

${LANDING.intro} Run it with \`${INSTALL_COMMANDS.npx}\`. Every page below is also served as Markdown to requests that accept \`text/markdown\`.

## Pages

${SITE_PAGES.map(({ path, title, description }) => `- [${title}](${SITE.url}${path}): ${description}`).join("\n")}

## Supported databases

${PRODUCTS.map(({ name, scheme, slug }) => `- [${name}](${SITE.url}/docs/databases#${slug}): \`${scheme}://\``).join("\n")}

## Features

${FEATURES.map(({ title, description }) => `- ${title}: ${description}`).join("\n")}

## Optional

- [OpenAPI spec](${SITE.url}/openapi.json): the API of the server db-studio runs locally
- [GitHub](${SITE.github}): source code and issues
`;

export const Route = createFileRoute("/llms.txt")({
	server: {
		handlers: {
			GET: () =>
				new Response(llms, {
					headers: {
						"content-type": "text/plain; charset=utf-8",
						"cache-control": "public, max-age=3600",
					},
				}),
		},
	},
});
