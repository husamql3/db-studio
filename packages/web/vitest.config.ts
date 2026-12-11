import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [react()],
	test: {
		globals: true,
		environment: "happy-dom",
		include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
		setupFiles: ["./tests/setup.ts"],
		// Vitest shares one cache at the repo root by default; turbo runs the packages in parallel and
		// each clears that cache after a lockfile change, so they collide (ENOTEMPTY).
		fsModuleCachePath: "node_modules/.vitest-cache",
	},
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src"),
		},
	},
});
