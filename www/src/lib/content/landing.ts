import { ENGINE_LIST } from "@/lib/content/engines";

/** The landing page's copy, shared with its Markdown version (src/markdown/pages.ts). */
export const LANDING = {
	intro: `Browse tables, edit records, and run queries on ${ENGINE_LIST} from one UI. One command, nothing to install.`,
	engines: {
		eyebrow: "Engines",
		title: "Works with your stack",
		description:
			"Every engine db-studio speaks, plus the databases built on their protocols. Pick one to see how to connect.",
	},
	features: { eyebrow: "Features", title: "Everything you need to manage your database" },
	sponsors: {
		eyebrow: "Sponsors",
		title: "Open for sponsorship",
		description: "db-studio is free and open source. Sponsors keep it that way.",
	},
};
