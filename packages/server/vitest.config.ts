import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		globals: true,
		environment: "node",
		include: ["tests/**/*.test.ts"],
		// Vitest shares one cache at the repo root by default; turbo runs the packages in parallel and
		// each clears that cache after a lockfile change, so they collide (ENOTEMPTY).
		fsModuleCachePath: "node_modules/.vitest-cache",
		coverage: {
			provider: "v8",
			reporter: ["text", "json", "html"],
			include: ["src/**/*.ts"],
			exclude: ["src/index.ts", "src/cmd/**"],
			// No thresholds by design. Coverage is reported, never ratcheted — a coverage floor
			// only ever gets met by writing the mock-heavy tests AGENTS.md forbids. Feature
			// verification lives in E2E runs and their artifacts.
		},
	},
	resolve: { tsconfigPaths: true },
});
