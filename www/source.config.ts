import { replaceSource } from "fumadocs-core/mdx-plugins/stringifier";
import { pageSchema } from "fumadocs-core/source/schema";
import { defineConfig, defineDocs } from "fumadocs-mdx/config";
import { z } from "zod";

type MarkdownFile = Parameters<typeof replaceSource>[0];

type MarkdownNode = Parameters<typeof replaceSource>[1];

/**
 * Pages quote values from code as `{expressions}`; print their values in each page's Markdown, not
 * their source. Inline code that quotes a value is written as <code> (backticks would print the
 * expression), so it becomes backticks again here.
 */
const remarkMarkdownValues = () => (tree: MarkdownNode, file: MarkdownFile) => {
	const visit = (node: MarkdownNode) => {
		if (node.type === "mdxTextExpression" || node.type === "mdxFlowExpression") {
			const statement = node.data?.estree?.body[0];
			replaceSource(
				file,
				node,
				statement?.type === "ExpressionStatement"
					? (s) => s.expression(statement.expression, node.value)
					: "",
			);
		} else if (node.type === "mdxJsxTextElement" && node.name === "code") {
			replaceSource(file, node, (s) => `\`${s.inner(node)}\``);
		}

		if ("children" in node) node.children.forEach(visit);
	};

	visit(tree);
};

export const docs = defineDocs({
	dir: "content/docs",
	docs: {
		// lastmod is the date the page's content last changed, for the sitemap; bump it with substantive edits.
		schema: pageSchema.extend({ lastmod: z.iso.date() }),
		// Each page's Markdown, for agents that ask for text/markdown (src/server.ts).
		postprocess: { includeProcessedMarkdown: { output: "function", headingIds: false } },
	},
});

export default defineConfig({ mdxOptions: { remarkPlugins: [remarkMarkdownValues] } });
