import { access, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parse as parseDotenv } from "dotenv";

const findEnvPath = async (startDir: string): Promise<string | null> => {
	let dir = resolve(startDir);

	for (;;) {
		const envPath = resolve(dir, ".env");

		try {
			await access(envPath);

			return envPath;
		} catch {
			// ENOENT or other: try parent
		}

		const parent = dirname(dir);

		if (parent === dir) return null;
		dir = parent;
	}
};

/**
 * The variables of the `.env` file `env` names, which must exist; without a name, of the nearest
 * `.env` from the working directory up, when there is one; none for `false` (`--no-env`).
 */
export const loadEnv = async (
	env: string | false | undefined,
): Promise<{ path: string; vars: Record<string, string> }> => {
	if (env === false) return { path: ".env", vars: {} };

	const envPath = env ? resolve(env) : await findEnvPath(process.cwd());

	if (!envPath) return { path: ".env", vars: {} };

	try {
		return { path: env || ".env", vars: parseDotenv(await readFile(envPath, "utf-8")) };
	} catch (err) {
		if (err instanceof Error && "code" in err && err.code === "ENOENT") {
			if (env) throw new Error(`No .env file at ${envPath}`, { cause: err });

			return { path: ".env", vars: {} };
		}

		throw err;
	}
};
