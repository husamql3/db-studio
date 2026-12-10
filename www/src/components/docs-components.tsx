import {
	DATABASE_ENGINES,
	DATABASE_TYPES,
	type DatabaseTypeSchema,
} from "@db-studio/shared/types";
import { asMarkdown } from "fumadocs-core/server";
import {
	CodeBlock,
	CodeBlockTab,
	CodeBlockTabs,
	CodeBlockTabsList,
	CodeBlockTabsTrigger,
	Pre,
} from "fumadocs-ui/components/codeblock";
import { DESKTOP_DOWNLOADS, downloadUrl } from "@/lib/content/desktop";
import { engineLimits } from "@/lib/content/engines";
import { INSTALL_COMMANDS } from "@/lib/content/install-commands";

// Docs components that render values from code. Each calls asMarkdown(), which opts it in to the
// Markdown version of its page (src/markdown/docs.tsx) and is false on the HTML page.

/** What an engine's traits leave out, as a list. */
const EngineLimits = ({ engine }: { engine: DatabaseTypeSchema }) => {
	asMarkdown();
	const limits = engineLimits(engine);

	return limits.length > 0 ? (
		<ul>
			{limits.map((limit) => (
				<li key={limit}>{limit}</li>
			))}
		</ul>
	) : null;
};

/** The install command for each package runner. */
const InstallTabs = () => {
	if (asMarkdown()) {
		return (
			<pre>
				<code className="language-bash">{Object.values(INSTALL_COMMANDS).join("\n")}</code>
			</pre>
		);
	}

	return (
		<CodeBlockTabs defaultValue="npx">
			<CodeBlockTabsList>
				{Object.keys(INSTALL_COMMANDS).map((runner) => (
					<CodeBlockTabsTrigger
						key={runner}
						value={runner}
					>
						{runner}
					</CodeBlockTabsTrigger>
				))}
			</CodeBlockTabsList>
			{Object.entries(INSTALL_COMMANDS).map(([runner, command]) => (
				<CodeBlockTab
					key={runner}
					value={runner}
				>
					<CodeBlock>
						<Pre>
							<code>{command}</code>
						</Pre>
					</CodeBlock>
				</CodeBlockTab>
			))}
		</CodeBlockTabs>
	);
};

/** The note the Create Index form shows, with the engines that show it. */
const IndexCreateNotes = () => {
	asMarkdown();
	const engines = new Map<string, string[]>();

	for (const type of DATABASE_TYPES) {
		const { label, indexes } = DATABASE_ENGINES[type];

		if (indexes && indexes.createNote) {
			engines.set(indexes.createNote, [...(engines.get(indexes.createNote) ?? []), label]);
		}
	}

	return (
		<ul>
			{[...engines].map(([note, labels]) => (
				<li key={note}>
					<strong>{new Intl.ListFormat("en").format(labels)}</strong>: {note}
				</li>
			))}
		</ul>
	);
};

/** The installer for each platform, linked to the latest release. */
const DesktopDownloads = () => {
	asMarkdown();

	return (
		<table>
			<thead>
				<tr>
					<th>Platform</th>
					<th>File</th>
				</tr>
			</thead>
			<tbody>
				{Object.values(DESKTOP_DOWNLOADS).map((download) => (
					<tr key={download.file}>
						<td>{download.platform}</td>
						<td>
							<a href={downloadUrl(download)}>{download.file}</a>
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
};

export const DOCS_COMPONENTS = {
	EngineLimits,
	InstallTabs,
	IndexCreateNotes,
	DesktopDownloads,
};
