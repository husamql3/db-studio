import mdx from "fumadocs-mdx/vite";
import { defineConfig } from "vitest/config";
import * as MdxConfig from "./source.config";

export default defineConfig({
	plugins: [mdx(MdxConfig)],
	resolve: { tsconfigPaths: true },
	test: {
		include: ["src/**/*.test.ts"],
		// Vitest shares one cache at the repo root by default; turbo runs the packages in parallel and
		// each clears that cache after a lockfile change, so they collide (ENOTEMPTY).
		fsModuleCachePath: "node_modules/.vitest-cache",
	},
});
