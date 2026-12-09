/**
 * The server child's environment: the app's own without DATABASE_URL, so a URL exported in the
 * user's shell never decides what the app opens; the /connect page does.
 */
export const serverEnv = (
	parent: NodeJS.ProcessEnv,
	{ port, dev }: { port: number; dev: boolean },
): NodeJS.ProcessEnv => {
	const env: NodeJS.ProcessEnv = {
		...parent,
		ELECTRON_RUN_AS_NODE: "1",
		NODE_ENV: dev ? "development" : "production",
		HOST: "127.0.0.1",
		PORT: String(port),
		// The log file wants plain text; picocolors (the CLI's colors) lets NO_COLOR win over
		// an inherited FORCE_COLOR.
		NO_COLOR: "1",
	};

	delete env.DATABASE_URL;

	return env;
};
