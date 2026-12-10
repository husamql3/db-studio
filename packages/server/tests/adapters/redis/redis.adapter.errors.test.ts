import { ReplyError } from "ioredis";
import { describe, expect, it } from "vitest";
import { READ_ONLY_MESSAGE } from "@/adapters/base.adapter.js";
import { RedisAdapter } from "@/adapters/redis/redis.adapter.js";
import { UnsupportedRedisServer } from "@/connectors/redis.js";
import { HTTPException } from "@/http-exception.js";

describe("RedisAdapter — error mapping (classifyError)", () => {
	const adapter = new RedisAdapter();

	for (const message of [
		"NOAUTH Authentication required.",
		"WRONGPASS invalid username-password pair",
		"LOADING Redis is loading the dataset in memory",
		"BUSY Redis is busy running a script",
		"CLUSTERDOWN The cluster is down",
	]) {
		it(`maps ${message.split(" ")[0]} to 503`, () => {
			expect(adapter.classifyError(new ReplyError(message)).status).toBe(503);
		});
	}

	it("maps a write refused by a read-only replica to 403", () => {
		const wrapped = adapter.classifyError(
			new ReplyError("READONLY You can't write against a read only replica."),
		);

		expect(wrapped).toMatchObject({ status: 403, message: READ_ONLY_MESSAGE });
	});

	it("maps a command the user may not run to 403", () => {
		const wrapped = adapter.classifyError(
			new ReplyError("NOPERM User default has no permissions to run the 'flushall' command"),
		);

		expect(wrapped.status).toBe(403);
	});

	it("maps an unsupported server to 400", () => {
		const wrapped = adapter.classifyError(new UnsupportedRedisServer("cluster mode"));

		expect(wrapped.status).toBe(400);
	});

	it("maps ECONNREFUSED to 503", () => {
		const error = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:6379"), {
			code: "ECONNREFUSED",
		});

		expect(adapter.classifyError(error).status).toBe(503);
	});

	it("preserves HTTPExceptions verbatim", () => {
		const http = new HTTPException(409, { message: "exists" });
		expect(adapter.classifyError(http)).toBe(http);
	});

	it("maps any other Redis reply error to 400 with its reply", () => {
		const wrapped = adapter.classifyError(
			new ReplyError("WRONGTYPE Operation against a key holding the wrong kind of value"),
		);

		expect(wrapped).toMatchObject({
			status: 400,
			message: expect.stringContaining("WRONGTYPE"),
		});
	});

	it("maps an error that is no Redis reply to 500", () => {
		expect(adapter.classifyError(new Error("something broke")).status).toBe(500);
	});
});
