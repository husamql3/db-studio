import { META } from "../packages/shared/src/constants/meta.ts";
import { CHANGELOG_GROUPS, changelog } from "../www/src/lib/content/changelog.ts";

const version = process.argv[2];

if (!version) {
	console.error("Usage: bun scripts/generate-release-notes.js <version>");
	process.exit(1);
}

const entry = changelog.find((item) => item.version === version);

if (!entry) {
	console.error(`Version ${version} not found in changelog`);
	process.exit(1);
}

const sections = CHANGELOG_GROUPS.filter(({ key }) => entry[key]?.length).map(
	({ key, label }) =>
		[
			`## ${label}`,
			...entry[key].map(
				({ text, usernames }) =>
					`- ${text}${usernames ? ` — ${usernames.map((u) => `@${u}`).join(", ")}` : ""}`,
			),
		].join("\n"),
);

console.log(
	[
		...sections,
		`## Desktop app

Installers are under **Assets**. Which one to pick and how to install: ${META.SITE_URL}/docs/desktop

macOS: the app is not signed yet, so remove the download quarantine after installing: ${META.SITE_URL}/docs/desktop#macos`,
	].join("\n\n"),
);
