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

Installers are under **Assets**. Which one to pick and how to install: https://dbstudio.sh/docs/desktop

macOS: the app is not signed yet, so run \`xattr -dr com.apple.quarantine /Applications/db-studio.app\` after installing.`,
	].join("\n\n"),
);
