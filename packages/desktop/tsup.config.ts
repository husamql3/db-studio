import { defineConfig } from "tsup";

// Every JS dependency is inlined; only Electron itself stays external. The packaged app
// therefore ships no node_modules of its own, which sidesteps Bun's isolated linker layout.
// The server child gets its own staged production install (see scripts/stage-server.mjs).
export default defineConfig({
	entry: { main: "src/main.ts", preload: "src/preload.ts" },
	format: ["cjs"],
	outDir: "dist-electron",
	outExtension: () => ({ js: ".cjs" }),
	platform: "node",
	// Electron 45 ships Node 24; scripts/stage-server.mjs targets the same Node for the server.
	target: "node24",
	external: ["electron"],
	sourcemap: true,
	clean: true,
});
