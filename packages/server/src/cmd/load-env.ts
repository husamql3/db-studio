import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parse as parseDotenv } from "dotenv";

const nearestEnvFile = (startDir: string): string | null => {
	for (let dir = resolve(startDir); ; dir = dirname(dir)) {
		const envPath = resolve(dir, ".env");

		if (existsSync(envPath)) return envPath;

		if (dirname(dir) === dir) return null;
	}
};

/**
 * The variables of the `.env` file `env` names, which must exist; without a name, of the nearest
 * `.env` from the working directory up, when there is one; none for `false` (`--no-env`).
 */
export const loadEnv = async (
	env: string | false | undefined,
): Promise<{ path: string; vars: Record<string, string> }> => {
	if (env) {
		const envPath = resolve(env);

		if (!existsSync(envPath)) throw new Error(`No .env file at ${envPath}`);

		return { path: env, vars: parseDotenv(await readFile(envPath, "utf-8")) };
	}

	const found = env === false ? null : nearestEnvFile(process.cwd());

	return { path: ".env", vars: found ? parseDotenv(await readFile(found, "utf-8")) : {} };
};
