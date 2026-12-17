import { DEFAULTS, META } from "@db-studio/shared/constants";
import { DATABASE_ENGINES } from "@db-studio/shared/types";
import { program } from "commander";
import type { CliFlags } from "@/config.js";

/** The engines db-studio opens, as the help and status output list them. */
export const SUPPORTED_DATABASES = Object.values(DATABASE_ENGINES)
	.map(({ label }) => label)
	.join(", ");

type Args = CliFlags & { open?: boolean; status?: boolean; version?: boolean };

const helpFooter = () => `
Supported databases:
  ${SUPPORTED_DATABASES}

Without a database URL, open the printed address and choose “Try sample database”.
Connections are saved to connections.json in DB_STUDIO_CONFIG_DIR, else ~/.dbstudio.

Examples:
  db-studio
  db-studio -e .env.local
  db-studio -p 4000
  db-studio -d postgresql://user:pass@localhost:5432/mydb
  db-studio -n MY_DATABASE_URL
  db-studio -e .env.production -n PROD_DB_URL
  db-studio --status

For more information, visit: ${META.SITE_DOCS_LINK}`;

// The flag tables in README.md and www/content/docs/getting-started.mdx list these options.
export const args = (): Args =>
	program
		.name("db-studio")
		.option("-e, --env <path>", "Path to custom .env file")
		.option("--no-env", "Do not read a .env file")
		.option("-p, --port <port>", `Port to run the server on (default: ${DEFAULTS.PORT})`)
		.option("--host <address>", "Address to listen on (default: 127.0.0.1)")
		.option("-d, --database-url <url>", "Database URL to use")
		.option("--no-database-url", "Start without a database, even when one is configured")
		.option("-n, --var-name <name>", "Custom environment variable name", DEFAULTS.VAR_NAME)
		.option("--open", "Open db-studio in the default browser")
		.option("--no-open", "Do not open db-studio in the default browser (default)")
		.option("-s, --status", "Check the configured URL syntax without connecting")
		.helpOption("-h, --help", "Show help")
		.option("-v, --version", "Show version")
		.addHelpText("after", helpFooter)
		.parse(process.argv)
		.opts<Args>();
