import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import mdx from "fumadocs-mdx/vite";
import { defineConfig } from "vite";
import * as MdxConfig from "./source.config";

const config = defineConfig({
	server: {
		port: Number.parseInt(process.env.PORT ?? "3000", 10),
	},
	preview: {
		port: Number.parseInt(process.env.PORT ?? "3000", 10),
	},
	resolve: { tsconfigPaths: true },
	plugins: [
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		devtools(),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		mdx(MdxConfig),
		{
			// The Worker resolves the "browser" export condition, which maps fumadocs' Markdown renderer to a stub that throws.
			name: "fumadocs-markdown-on-worker",
			enforce: "pre",
			applyToEnvironment: (environment) => environment.name === "ssr",
			resolveId: (id) =>
				id === "fumadocs-core/server" ? fileURLToPath(import.meta.resolve(id)) : undefined,
		},
	],
});

export default config;
