import { type AddressInfo, createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { allocatePort, DESKTOP_PORT, preferredPort } from "./port";

// Every launch took a random port, so the window landed on a new origin and lost its
// localStorage: saved queries, theme, preferences, and the telemetry notice flag.
describe("allocatePort", () => {
	const servers: Server[] = [];

	const occupy = (port: number) =>
		new Promise<number>((resolve, reject) => {
			const server = createServer();
			servers.push(server);
			server.once("error", reject);
			server.listen(port, "127.0.0.1", () => {
				// SAFETY: a TCP server listening on a host reports an AddressInfo.
				resolve((server.address() as AddressInfo).port);
			});
		});

	const release = (server: Server) =>
		new Promise<void>((resolve) => server.close(() => resolve()));

	afterEach(async () => {
		await Promise.all(servers.splice(0).map(release));
	});

	it("returns the preferred port on every launch while it is free", async () => {
		// Borrow a port the OS knows is free, then release it for the allocator.
		const port = await occupy(0);
		await Promise.all(servers.splice(0).map(release));

		expect(await allocatePort(port)).toBe(port);
		expect(await allocatePort(port)).toBe(port);
		await expect(occupy(port)).resolves.toBe(port);
	});

	it("falls back to another free port when a listener holds the preferred one", async () => {
		const taken = await occupy(0);

		const port = await allocatePort(taken);

		expect(port).not.toBe(taken);
		await expect(occupy(port)).resolves.toBe(port);
	});
});

describe("preferredPort", () => {
	it("takes DB_STUDIO_DESKTOP_PORT when it is a valid port and ignores it otherwise", () => {
		expect(preferredPort({ DB_STUDIO_DESKTOP_PORT: "44104" })).toBe(44104);
		expect(preferredPort({})).toBe(DESKTOP_PORT);
		expect(preferredPort({ DB_STUDIO_DESKTOP_PORT: "70000" })).toBe(DESKTOP_PORT);
		expect(preferredPort({ DB_STUDIO_DESKTOP_PORT: "abc" })).toBe(DESKTOP_PORT);
	});
});
