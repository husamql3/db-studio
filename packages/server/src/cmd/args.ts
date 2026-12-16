import { DEFAULTS, META } from "@db-studio/shared/constants";
import { DATABASE_ENGINES } from "@db-studio/shared/types";
import { program } from "commander";

type Args = {
	env?: string;
	port?: string;
	databaseUrl?: string;
	varName?: string;
	open?: boolean;
	sample?: boolean;
	status?: boolean;
	version?: boolean;
};

const HELP_FOOTER = `
Supported databases:
  ${Object.values(DATABASE_ENGINES)
		.map(({ label }) => label)
		.join(", ")}

Without a database URL, choose one on the Connect page in the browser,
or start with --sample to explore a small shop database.
Connections are saved to ~/.dbstudio/connections.json.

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

export const args = () => {
	program
		.name("db-studio")
		.option("-e, --env <path>", "Path to a .env file (default: nearest .env and .env.local)")
		.option("-p, --port <port>", `Port to run the server on (default: ${DEFAULTS.PORT})`)
		.option("-d, --database-url <url>", "Database URL to use")
		.option(
			"-n, --var-name <name>",
			`Custom environment variable name (default: ${DEFAULTS.VAR_NAME})`,
		)
		.option("--sample", "Open the sample database instead of a configured one")
		.option("--open", "Open db-studio in the default browser (default in a terminal)")
		.option("--no-open", "Do not open the browser (default in CI and when output is piped)")
		.option("-s, --status", "Show whether a database URL is configured")
		.helpOption("-h, --help", "Show help")
		.option("-v, --version", "Show version")
		.addHelpText("after", HELP_FOOTER)
		.parse(process.argv);

	const options = program.opts<Args>();
	const hasOpen = process.argv.includes("--open");
	const hasNoOpen = process.argv.includes("--no-open");

	if (hasOpen && hasNoOpen) {
		program.error("Do not combine --open and --no-open");
	}

	const open = resolveShouldOpen({
		flag: hasOpen ? true : hasNoOpen ? false : undefined,
		isTTY: process.stdout.isTTY,
		ci: process.env.CI,
	});

	return { ...options, open };
};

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
