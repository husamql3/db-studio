import mdx from "fumadocs-mdx/vite";
import { defineConfig } from "vitest/config";
import * as MdxConfig from "./source.config";

export default defineConfig({
	plugins: [mdx(MdxConfig)],
	resolve: { tsconfigPaths: true },
	test: {
		include: ["src/**/*.test.ts"],
	},
});
