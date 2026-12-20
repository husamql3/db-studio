import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parse as parseDotenv } from "dotenv";

/** Read in this order, so `.env.local` overrides `.env`, as in Next.js, Vite and TanStack. */
const ENV_FILES = [".env", ".env.local"];

/** Each value, and the path of the file it came from. */
export type LoadedEnv = { values: Record<string, string>; sources: Record<string, string> };

const readEnvFile = async (path: string) => {
	try {
		return parseDotenv(await readFile(path, "utf-8"));
	} catch (err) {
		if (err instanceof Error && "code" in err && err.code === "ENOENT") return null;
		throw err;
	}
};

const merge = (files: [path: string, values: Record<string, string>][]): LoadedEnv => {
	const loaded: LoadedEnv = { values: {}, sources: {} };

	for (const [path, values] of files) {
		for (const [key, value] of Object.entries(values)) {
			loaded.values[key] = value;
			loaded.sources[key] = path;
		}
	}

	return loaded;
};

/**
 * The variables of the env file `env` names, which must exist. Without a name, `.env` and
 * `.env.local` of the nearest directory, walking up from `cwd`, that has either; none for
 * `false` (`--no-env`).
 */
export const loadEnv = async (
	env: string | false | undefined,
	cwd = process.cwd(),
): Promise<LoadedEnv> => {
	if (env) {
		const path = resolve(cwd, env);
		const values = await readEnvFile(path);

		if (!values) throw new Error(`No .env file at ${path}`);

		return merge([[path, values]]);
	}

	if (env === false) return merge([]);

	for (let dir = resolve(cwd); ; dir = dirname(dir)) {
		const files: [string, Record<string, string>][] = [];

		for (const name of ENV_FILES) {
			const path = resolve(dir, name);
			const values = await readEnvFile(path);

			if (values) files.push([path, values]);
		}

		if (files.length > 0 || dirname(dir) === dir) return merge(files);
	}
};
