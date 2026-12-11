import type { RequestWatcher } from "@/shared/api";

const timestamp = () =>
	new Date().toLocaleTimeString("en-US", {
		hour12: false,
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		fractionalSecondDigits: 3,
	});

/** Every API request in the browser console, for development. */
export const requestLogger: RequestWatcher = {
	sent(config) {
		const method = config.method?.toUpperCase() ?? "GET";

		console.groupCollapsed(`[${timestamp()}] ${method} ${config.url}`);

		if (config.params && Object.keys(config.params).length > 0) {
			console.log("Params:", config.params);
		}

		if (config.data) console.log("Body:", config.data);

		console.groupEnd();
	},

	answered(response, duration) {
		const method = response.config.method?.toUpperCase() ?? "GET";

		console.groupCollapsed(
			`[${timestamp()}] ${method} ${response.config.url} ${response.status} (${duration}ms)`,
		);
		console.log("Response:", response.data);
		console.groupEnd();
	},

	failed(error, duration) {
		const method = error.config?.method?.toUpperCase() ?? "GET";
		const status = error.response?.status ?? "ERR";

		console.groupCollapsed(
			`[${timestamp()}] ${method} ${error.config?.url} ${status} (${duration}ms)`,
		);
		console.log("Error:", error.response?.data ?? error.message);
		console.groupEnd();
	},
};
