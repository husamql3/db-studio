import { type AddressInfo, createServer } from "node:net";

/**
 * The window's origin is `http://127.0.0.1:<port>`, and localStorage (saved queries, theme,
 * preferences) belongs to that origin. A fixed port keeps it across restarts; the CLI's 3333
 * stays free.
 */
export const DESKTOP_PORT = 43333;

/** `DB_STUDIO_DESKTOP_PORT` when it names a valid port, else {@link DESKTOP_PORT}. */
export const preferredPort = (env: NodeJS.ProcessEnv): number => {
	const port = Number(env.DB_STUDIO_DESKTOP_PORT);

	return Number.isInteger(port) && port > 0 && port < 65_536 ? port : DESKTOP_PORT;
};

const listen = (port: number) =>
	new Promise<number>((resolve, reject) => {
		const probe = createServer();
		probe.on("error", reject);
		probe.listen(port, "127.0.0.1", () => {
			// SAFETY: a TCP server listening on a host reports an AddressInfo, never a pipe name.
			const { port: bound } = probe.address() as AddressInfo;
			probe.close(() => resolve(bound));
		});
	});

/**
 * `preferred` when it is free on 127.0.0.1, else any free port. The fallback still starts the
 * app, on an origin without the saved localStorage.
 */
export const allocatePort = async (preferred: number): Promise<number> => {
	try {
		return await listen(preferred);
	} catch (error) {
		// SAFETY: listen() fails only with system errors, which carry an errno code.
		const code = (error as NodeJS.ErrnoException).code;

		if (code === "EADDRINUSE" || code === "EACCES") return listen(0);
		throw error;
	}
};
