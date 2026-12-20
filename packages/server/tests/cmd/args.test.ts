import { describe, expect, it } from "vitest";
import { resolveShouldOpen } from "@/cmd/args.js";

// Failure modes:
// 1. The desktop app spawns the CLI with piped stdout; opening by default there would pop an
//    extra browser tab next to its own window. The same goes for scripts and CI.
// 2. An explicit --open or --no-open is overridden by the TTY/CI default.
// 3. An interactive `npx db-studio` still never opens the browser unless --open is passed.

describe("resolveShouldOpen", () => {
	it.each([
		["--open in a non-TTY CI run", { flag: true, isTTY: false, ci: "true" }, true],
		[
			"--no-open in an interactive terminal",
			{ flag: false, isTTY: true, ci: undefined },
			false,
		],
		[
			"no flag in an interactive terminal",
			{ flag: undefined, isTTY: true, ci: undefined },
			true,
		],
		["no flag with piped stdout", { flag: undefined, isTTY: undefined, ci: undefined }, false],
		["no flag in a CI terminal", { flag: undefined, isTTY: true, ci: "true" }, false],
	])("%s", (_, input, expected) => {
		expect(resolveShouldOpen(input)).toBe(expected);
	});
});
