/** Request headers the web app, the server and the AI proxy agree on. */
export const HEADERS = {
	/** Names one request in the browser, the server's logs and error reports, and the proxy. */
	REQUEST_ID: "x-request-id",
	/** The server connection a browser tab works with. */
	CONNECTION_ID: "x-connection-id",
	/** The browser's Global Privacy Control signal; the server turns telemetry off. */
	GPC: "x-db-studio-gpc",
} as const;
