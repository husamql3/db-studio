import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig } from "vite";
// A relative import: the config loader leaves workspace packages to Node, which cannot run their TypeScript.
import { SENTRY_UPLOAD, sentryRelease } from "../shared/src/constants/defaults";

const serverPackage = JSON.parse(
	readFileSync(fileURLToPath(new URL("../server/package.json", import.meta.url)), "utf8"),
) as { version: string };

export default defineConfig(({ mode }) => {
	const isProduction = mode === "production";
	const shouldUploadSourceMaps = isProduction && Boolean(process.env.SENTRY_AUTH_TOKEN);
	const port = Number.parseInt(process.env.PORT ?? "3001", 10);

	return {
		define: {
			"import.meta.env.VITE_APP_VERSION": JSON.stringify(serverPackage.version),
		},
		build: {
			outDir: "dist",
			minify: "esbuild",
			target: "esnext",
			rollupOptions: {
				output: {
					manualChunks(id) {
						// No manual chunks for Monaco, Sentry or PostHog: a manual chunk can receive code the
						// entry needs (Vite's preload helper landed in Monaco's), and then the entry imports
						// the whole chunk at startup. Left alone, lazily imported libraries stay lazy.
						if (id.includes("@radix-ui") || id.includes("node_modules/radix-ui")) {
							return "radix-ui";
						}

						if (id.includes("lucide-react")) {
							return "icons";
						}

						// TanStack libraries, except the AI packages, which the assistant loads when it first opens
						if (id.includes("@tanstack") && !id.includes("@tanstack/ai")) {
							return "tanstack";
						}

						if (id.includes("react-dom")) {
							return "react-dom";
						}
					},
				},
			},
			sourcemap: shouldUploadSourceMaps ? "hidden" : false,
			// Monaco is large but lazy-loaded.
			chunkSizeWarningLimit: 1000,
		},
		optimizeDeps: {
			include: [
				"monaco-editor",
				"react",
				"react-dom",
				"@tanstack/react-query",
				"@tanstack/react-router",
				"@tanstack/ai-react",
				"lucide-react",
			],
			exclude: [
				"@tanstack/react-query-devtools",
				"@tanstack/react-router-devtools",
				"@tanstack/react-ai-devtools",
			],
		},
		plugins: [
			{
				// The dev server's favicon carries a dot (scripts/generate-favicons.ts).
				name: "dev-favicon",
				transformIndexHtml: (html: string) =>
					mode === "development" ? html.replace("/favicon.png", "/favicon-dev.png") : html,
			},
			tailwindcss(),
			devtools({ removeDevtoolsOnBuild: true }),
			tanstackRouter({
				target: "react",
				autoCodeSplitting: true,
				disableLogging: true,
			}),
			viteReact(),
			visualizer({
				open: false,
				gzipSize: true,
				brotliSize: true,
				filename: "stats.html",
			}),
			...(shouldUploadSourceMaps
				? [
						sentryVitePlugin({
							...SENTRY_UPLOAD,
							authToken: process.env.SENTRY_AUTH_TOKEN,
							project: "db-studio-web",
							release: { name: sentryRelease(serverPackage.version) },
						}),
					]
				: []),
		],
		resolve: {
			alias: {
				"@": fileURLToPath(new URL("./src", import.meta.url)),
			},
		},
		server: {
			port,
			host: true,
		},
	};
});
