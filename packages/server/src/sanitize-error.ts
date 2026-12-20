import { DATABASE_ENGINES } from "@db-studio/shared/types";

const SCHEMES = Object.values(DATABASE_ENGINES)
	.flatMap(({ protocols }) => Object.keys(protocols))
	.map((protocol) => protocol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
	.join("|");

const CONNECTION_URL = new RegExp(`\\b(?:${SCHEMES}):\\/\\/\\S+`, "gi");

/** Query parameters that carry a credential, by lowercased name. */
const SECRET_PARAMS = new Set(["authtoken", "password", "token"]);

/** Whether a query parameter carries a credential, named as the driver decodes it: `%61uthToken` is `authToken`. */
export const isSecretParam = (name: string): boolean => {
	try {
		return SECRET_PARAMS.has(decodeURIComponent(name.replaceAll("+", " ")).toLowerCase());
	} catch {
		return SECRET_PARAMS.has(name.toLowerCase());
	}
};

const QUERY_PARAM = /(?<![\w%])([\w%.+-]+)=([^&\s]+)/g;

/**
 * Redact database connection URLs from error text before printing them.
 * The whole URL is replaced — including hosts and credentials that contain
 * `,` or `)`, such as mongodb replica set URIs — while trailing punctuation
 * that belongs to the surrounding prose is kept. A credential parameter of any
 * other URL (the libSQL client's https:// one) keeps its name only.
 */
export const sanitizeErrorMessage = (message: string): string =>
	message
		.replace(
			CONNECTION_URL,
			(url) => `the configured database${url.match(/[),.]+$/)?.[0] ?? ""}`,
		)
		.replace(QUERY_PARAM, (param, name: string) =>
			isSecretParam(name) ? `${name}=[redacted]` : param,
		);
