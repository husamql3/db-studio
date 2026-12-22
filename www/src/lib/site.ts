import { META } from "@db-studio/shared/constants";

const NPM_PACKAGE = "db-studio";
const SLOGAN = "Every database. One studio";

/** The site's identity and the addresses it links to. */
export const SITE = {
	name: "db-studio",
	slogan: SLOGAN,
	description: `${SLOGAN}. Browse tables, edit records, and run queries in a free, open-source database GUI.`,
	url: META.SITE_URL,
	host: new URL(META.SITE_URL).hostname,
	image: { path: "/og-image.png", width: 1200, height: 630 },
	github: META.SITE_GITHUB_LINK,
	/** `owner/name`, as the GitHub API addresses the repository. */
	githubRepo: new URL(META.SITE_GITHUB_LINK).pathname.slice(1),
	releases: `${META.SITE_GITHUB_LINK}/releases`,
	x: "https://x.com/dbstudio_sh",
	npmPackage: NPM_PACKAGE,
	npm: `https://www.npmjs.com/package/${NPM_PACKAGE}`,
	author: {
		name: "Hüsam",
		avatar: "/avocado.png",
		github: "https://github.com/husamql3",
		x: "https://x.com/husamql3",
	},
};

/** The site's sections, linked from the header and the footer. */
export const NAV_LINKS = [
	{ label: "Home", to: "/", activeOptions: { exact: true } },
	{ label: "Roadmap", to: "/roadmap" },
	{ label: "Docs", to: "/docs/$" },
	{ label: "Changelog", to: "/changelog" },
] as const;
