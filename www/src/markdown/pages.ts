import { FEATURES } from "@/components/features";
import { type ChangelogEntry, changelog } from "@/lib/content/changelog";
import { ENGINE_PAGES, type EnginePageContent, PRODUCTS } from "@/lib/content/engines";
import { INSTALL_COMMANDS } from "@/lib/content/install-commands";
import { LANDING } from "@/lib/content/landing";
import { roadmapItems } from "@/lib/content/roadmap";
import { SPONSOR_EMAIL, type Sponsor, sponsorTiers } from "@/lib/content/sponsors";
import { SITE } from "@/lib/site";
import { PAGES, SITE_PAGES } from "@/lib/site-pages";
import { readSponsors } from "@/lib/sponsors-store";
import { docsMarkdown } from "./docs";

const changelogEntryLine = ({ text, username }: ChangelogEntry): string => {
	const usernames = username ? (Array.isArray(username) ? username : [username]) : [];
	const credit = usernames.map((u) => `[@${u}](https://github.com/${u})`).join(", ");

	return `- ${text}${credit ? ` — ${credit}` : ""}`;
};

const changelogMarkdown = (): string => {
	const sections = changelog.map((item) => {
		const lines = [`## v${item.version} — ${item.title} (${item.date})`];

		if (item.tags?.length) lines.push(`Tags: ${item.tags.join(", ")}`);

		if (item.image) lines.push(`![v${item.version}](${SITE.url}${item.image})`);

		if (item.features?.length)
			lines.push("### Features", item.features.map(changelogEntryLine).join("\n"));

		if (item.improvements?.length)
			lines.push("### Improvements", item.improvements.map(changelogEntryLine).join("\n"));

		if (item.bugsFixed?.length)
			lines.push("### Bug fixes", item.bugsFixed.map(changelogEntryLine).join("\n"));

		return lines.join("\n\n");
	});

	return `# Changelog\n\n${PAGES.changelog.description}\n\n${sections.join("\n\n")}\n`;
};

const roadmapMarkdown = (): string => {
	const sections = roadmapItems.map((section) => {
		const tasks = section.items
			.map(
				(task) =>
					`- [${task.status === "completed" ? "x" : " "}] ${task.title}${
						task.status === "in-progress" ? " _(in progress)_" : ""
					}`,
			)
			.join("\n");

		return `## ${section.title} (${section.status})\n\n${tasks}`;
	});

	return `# Roadmap\n\n${PAGES.roadmap.description}\n\n${sections.join("\n\n")}\n`;
};

const landingMarkdown = (sponsors: Sponsor[]): string => `# ${SITE.name}

${SITE.slogan}

${LANDING.intro}

## Getting Started

Launch instantly from your terminal, no installation needed:

\`\`\`bash
${INSTALL_COMMANDS.npx}    # or: ${INSTALL_COMMANDS.yarn} / ${INSTALL_COMMANDS.pnpm} / ${INSTALL_COMMANDS.bun}
\`\`\`

## ${LANDING.engines.title}

${LANDING.engines.description}

${PRODUCTS.map(
	({ name, slug, scheme }) =>
		`- [${name}](${SITE.url}/docs/databases#${slug}) — \`${scheme}://\``,
).join("\n")}

## ${LANDING.features.title}

${FEATURES.map(({ title, description }) => `- **${title}** — ${description}`).join("\n")}

## Links

${SITE_PAGES.filter(({ path }) => path !== PAGES.home.path)
	.map(({ path, title }) => `- [${title}](${SITE.url}${path})`)
	.join("\n")}
- [GitHub](${SITE.github})

## ${LANDING.sponsors.title}

${LANDING.sponsors.description}

${sponsorTiers
	.map(({ id, label, price, spots }) => {
		const inTier = sponsors.filter((s) => s.tier === id);

		return `- **${label}** (${price}, ${Math.max(0, spots - inTier.length)} of ${spots} open)${inTier.map((s) => `\n  - [${s.name}](${s.url})`).join("")}`;
	})
	.join("\n")}

Interested in sponsoring db-studio? Reach out at ${SPONSOR_EMAIL}
`;

const engineMarkdown = (page: EnginePageContent): string => `# ${page.headline}

${page.intro}

\`\`\`bash
${page.command}
\`\`\`

## What you can do with ${page.name}

${page.highlights.map(({ title, text }) => `- **${title}** — ${text}`).join("\n")}

## Good to know

${page.limits.map((limit) => `- ${limit}`).join("\n")}

Full details: [${page.name} docs](${SITE.url}/docs/databases#${page.slug})

## FAQ

${page.faq.map(({ question, answer }) => `### ${question}\n\n${answer}`).join("\n\n")}
`;

/**
 * Markdown version of every public page, keyed by pathname.
 * Returns null for paths that have no markdown representation.
 */
export const getMarkdownForPath = async (pathname: string): Promise<string | null> => {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

	if (path === PAGES.home.path) return landingMarkdown(await readSponsors());

	if (path === PAGES.changelog.path) return changelogMarkdown();

	if (path === PAGES.roadmap.path) return roadmapMarkdown();

	const enginePage = ENGINE_PAGES.find((page) => page.path === path);

	if (enginePage) return engineMarkdown(enginePage);

	return docsMarkdown(path);
};
