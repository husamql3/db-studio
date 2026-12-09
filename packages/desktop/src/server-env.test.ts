import { describe, expect, it } from "vitest";
import { serverEnv } from "./server-env";

// A DATABASE_URL exported in the user's shell reached the server child, which exited when the
// URL was unreachable, so the app showed a fatal error and quit instead of opening /connect.
describe("serverEnv", () => {
	it("drops an inherited DATABASE_URL and keeps the rest of the environment", () => {
		const env = serverEnv(
			{ DATABASE_URL: "postgres://u:p@127.0.0.1:1/dead", PATH: "/usr/bin", HOME: "/home/u" },
			{ port: 4321, dev: false },
		);

		expect(env).not.toHaveProperty("DATABASE_URL");
		expect(env).toMatchObject({ PATH: "/usr/bin", HOME: "/home/u", PORT: "4321" });
	});
});
