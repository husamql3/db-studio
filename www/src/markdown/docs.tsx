import { asMarkdown, md } from "fumadocs-core/server";
import type { ReactNode } from "react";
import { DOCS_COMPONENTS } from "@/components/docs-components";
import { source } from "@/lib/source";

type Props = { title?: ReactNode; children?: ReactNode };

// Each calls asMarkdown() to opt in; a component that does not is written out as JSX.
// Block children arrive starting with a newline, so one more after a title makes the blank line.
const children = ({ children }: Props) => {
	asMarkdown();

	return children;
};

const titled = ({ title, children }: Props) => {
	asMarkdown();

	return md`### ${title}\n${children}`;
};

/** The docs MDX components as Markdown, in place of the Fumadocs UI ones in src/routes/docs/$.tsx. */
const MARKDOWN_COMPONENTS = {
	...DOCS_COMPONENTS,
	Cards: children,
	Card: titled,
	Accordions: children,
	Accordion: titled,
	Callout: ({ title, children }: Props) => {
		asMarkdown();

		return md.linePrefix("> ")`${title ? md`**${title}**\n` : ""}${children}`;
	},
};

/** A docs page as Markdown, or null when no docs page has this path. */
export const docsMarkdown = async (path: string) => {
	const page = source.getPages().find(({ url }) => url === path);

	if (!page) return null;

	const body = await page.data.getText("processed", { components: MARKDOWN_COMPONENTS });

	return [`# ${page.data.title}`, page.data.description, body].filter(Boolean).join("\n\n");
};
