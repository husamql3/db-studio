// Stages the server for each arch, then runs electron-builder once with the version taken from
// packages/server so desktop releases stay in lockstep with the CLI. Both Mac arches go in one
// run so electron-builder writes one latest-mac.yml listing both.
//
//   node scripts/package.mjs --mac --arch arm64 --arch x64
//   node scripts/package.mjs --win --arch x64
//   node scripts/package.mjs --linux --arch x64
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const listedArchs = args.filter((_, i) => args[i - 1] === "--arch");
const archs = listedArchs.length > 0 ? listedArchs : [process.arch];

// Everything except `--arch <value>` is forwarded to electron-builder (e.g. --mac, --win, --dir).
const forwarded = args.filter((arg, i) => arg !== "--arch" && args[i - 1] !== "--arch");

const { version } = JSON.parse(
	readFileSync(path.resolve(desktopDir, "../server/package.json"), "utf8"),
);

const run = (file, runArgs) =>
	execFileSync(file, runArgs, {
		cwd: desktopDir,
		stdio: "inherit",
		shell: process.platform === "win32",
	});

run(process.execPath, [path.join(desktopDir, "scripts/ensure-electron.mjs")]);

for (const arch of archs) {
	run(process.execPath, [path.join(desktopDir, "scripts/stage-server.mjs"), "--arch", arch]);
}

run("bunx", [
	"electron-builder",
	...forwarded,
	...archs.map((arch) => `--${arch}`),
	"--publish",
	"never",
	`--config.extraMetadata.version=${version}`,
]);
