import { quoteRedisArg } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { tokenizeCommands } from "@/adapters/redis/redis.runner.js";

describe("tokenizeCommands", () => {
	it("splits whitespace-separated tokens", () => {
		expect(tokenizeCommands("GET foo")).toEqual([["GET", "foo"]]);
	});

	it("preserves double-quoted strings", () => {
		expect(tokenizeCommands('SET foo "hello world"')).toEqual([["SET", "foo", "hello world"]]);
	});

	it("preserves single-quoted strings", () => {
		expect(tokenizeCommands("HSET k field 'value with space'")).toEqual([
			["HSET", "k", "field", "value with space"],
		]);
	});

	it("supports backslash-escapes inside double quotes", () => {
		expect(tokenizeCommands('SET k "she said \\"hi\\""')).toEqual([
			["SET", "k", 'she said "hi"'],
		]);
	});

	it("keeps an empty quoted argument", () => {
		expect(tokenizeCommands('SET k ""')).toEqual([["SET", "k", ""]]);
	});

	it("reads one command per line, keeping a line break inside quotes", () => {
		expect(tokenizeCommands('SET a 1\n\nSET b "x\ny"\n')).toEqual([
			["SET", "a", "1"],
			["SET", "b", "x\ny"],
		]);
	});

	it("reads back every argument quoteRedisArg quotes", () => {
		const args = ["plain", "", "two words", 'quote " and \\ slash', "line\nbreak", "it's"];

		expect(tokenizeCommands(args.map(quoteRedisArg).join(" "))).toEqual([args]);
	});

	it("throws on unterminated quotes", () => {
		expect(() => tokenizeCommands('SET k "open')).toThrow();
	});
});
