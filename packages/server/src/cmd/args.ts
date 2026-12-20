import { DEFAULTS, META } from "@db-studio/shared/constants";
import { DATABASE_ENGINES } from "@db-studio/shared/types";
import { program } from "commander";
import type { CliFlags } from "@/config.js";

/** The engines db-studio opens, as the help and status output list them. */
export const SUPPORTED_DATABASES = Object.values(DATABASE_ENGINES)
	.map(({ label }) => label)
	.join(", ");

type Args = CliFlags & {
	open: boolean;
	sample?: boolean;
	status?: boolean;
	version?: boolean;
};

const helpFooter = () => `
Supported databases:
  ${SUPPORTED_DATABASES}

Without a database URL, choose one on the Connect page in the browser,
or start with --sample to explore a small shop database.
Connections are saved to connections.json in DB_STUDIO_CONFIG_DIR, else ~/.dbstudio.

Examples:
  db-studio
  db-studio --sample
  db-studio --no-open
  db-studio -p 4000
  db-studio -d postgresql://user:pass@localhost:5432/mydb
  db-studio -n MY_DATABASE_URL
  db-studio -e .env.production -n PROD_DB_URL
  db-studio --status

For more information, visit: ${META.SITE_DOCS_LINK}`;

/**
 * An explicit --open or --no-open wins. Otherwise open only in an interactive terminal outside
 * CI, so the desktop app (which pipes the CLI's stdout), scripts and CI never open a tab.
 */
export const resolveShouldOpen = ({
	flag,
	isTTY,
	ci,
}: {
	flag: boolean | undefined;
	isTTY: boolean | undefined;
	ci: string | undefined;
}) => flag ?? (Boolean(isTTY) && (!ci || ci === "false"));

// The flag tables in README.md and www/content/docs/getting-started.mdx list these options.
export const args = (): Args => {
	const flags = program
		.name("db-studio")
		.option("-e, --env <path>", "Path to a .env file (default: nearest .env and .env.local)")
		.option("--no-env", "Do not read a .env or .env.local file")
		.option("-p, --port <port>", `Port to run the server on (default: ${DEFAULTS.PORT})`)
		.option("--host <address>", "Address to listen on (default: 127.0.0.1)")
		.option("-d, --database-url <url>", "Database URL to use")
		.option("--no-database-url", "Start without a database, even when one is configured")
		.option("-n, --var-name <name>", "Custom environment variable name", DEFAULTS.VAR_NAME)
		.option("--sample", "Open the sample database instead of a configured one")
		.option("--open", "Open db-studio in the default browser (default in a terminal)")
		.option("--no-open", "Do not open the browser (default in CI and when output is piped)")
		.option("-s, --status", "Check the configured URL syntax without connecting")
		.helpOption("-h, --help", "Show help")
		.option("-v, --version", "Show version")
		.addHelpText("after", helpFooter)
		.parse(process.argv)
		.opts<Omit<Args, "open"> & { open?: boolean }>();

	return {
		...flags,
		open: resolveShouldOpen({
			flag: flags.open,
			isTTY: process.stdout.isTTY,
			ci: process.env.CI,
		}),
	};
};
