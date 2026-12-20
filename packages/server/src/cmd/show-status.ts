import { intro, note, outro } from "@clack/prompts";
import { DATABASE_ENGINES } from "@db-studio/shared/types";
import color from "picocolors";
import { SUPPORTED_DATABASES } from "@/cmd/args.js";
import { loadEnv } from "@/cmd/load-env.js";
import { type CliFlags, startupDatabaseUrl } from "@/config.js";
import { normalizeConnectionUrl, parseConnectionUrl } from "@/connection-url.js";

export const showStatus = async (flags: CliFlags) => {
	intro(color.inverse(" db-studio "));

	const { varName } = flags;
	const dotenv = await loadEnv(flags.env);
	const databaseUrl = startupDatabaseUrl(flags, process.env, dotenv);

	if (databaseUrl) {
		parseConnectionUrl(normalizeConnectionUrl(databaseUrl.url));
		outro(color.green(`✓ Valid URL syntax (${databaseUrl.source}). Connection not tested.`));
	} else {
		note(color.red(`✗ ${varName} not found`), "Status");
		console.log(color.yellow("\n  To configure database connection:"));
		console.log(color.dim(`  • Supported databases: ${SUPPORTED_DATABASES}`));
		console.log(
			color.dim(
				`  • Also via wire-compatible URLs: ${Object.values(DATABASE_ENGINES)
					.flatMap(({ protocols }) => Object.entries(protocols))
					.filter(([, traits]) => "driverScheme" in traits)
					.map(([scheme]) => `${scheme}://`)
					.join(", ")}`,
			),
		);
		console.log(
			color.dim(
				`  • Add ${varName} to your .env or .env.local file, or set it in process.env`,
			),
		);
		console.log(color.dim("  • Use -d flag: db-studio -d <url>"));
		console.log(color.dim("  • Use -e flag: db-studio -e <path-to-env>"));
		console.log(color.dim("  • Use -n flag: db-studio -n <var-name>"));
		console.log(color.dim("  • No database yet? db-studio --sample opens a sample one\n"));

		outro(color.yellow("⚠ No database connection configured"));
	}
};
