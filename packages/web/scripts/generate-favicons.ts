/**
 * Generates public/favicon-dev.png (checked in), the dev server's favicon: the base icon with a
 * green dot. Re-run whenever public/favicon.png (the base logo) changes. sharp is not a
 * dependency, so add it for the run:
 *   bun add --no-save sharp && bunx tsx scripts/generate-favicons.ts
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const publicDir = fileURLToPath(new URL("../public", import.meta.url));
const basePath = path.join(publicDir, "favicon.png");

const { width, height } = await sharp(basePath).metadata();

if (!width || !height) throw new Error(`Could not read dimensions of ${basePath}`);

// Dot sized ~35% of the icon width, tucked inside the rounded corner so it
// stays on the black background rather than the transparent corner cut.
const radius = Math.round(width * 0.175);
const stroke = Math.round(width * 0.024);
const center = Math.round(width * 0.765);

const overlay = Buffer.from(
	`<svg width="${width}" height="${height}">
		<circle cx="${center}" cy="${center}" r="${radius}" fill="#22c55e" stroke="#000000" stroke-width="${stroke}" />
	</svg>`,
);

const outPath = path.join(publicDir, "favicon-dev.png");

await sharp(basePath)
	.composite([{ input: overlay }])
	.png()
	.toFile(outPath);

console.log(`wrote ${outPath}`);
