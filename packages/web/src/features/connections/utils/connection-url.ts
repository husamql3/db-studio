import {
	DATABASE_ENGINES,
	DATABASE_TYPES,
	dbTypeFromProtocol,
	type ProtocolTraits,
} from "@db-studio/shared/types";

/**
 * How the Fields form asks for a connection: a server address, a file, a hosted database's
 * address, or a hosted service's account and database.
 */
type FieldsKind = "server" | "file" | "hosted" | "service";

export interface FormEngine {
	scheme: string;
	label: string;
	kind: FieldsKind;
	/** A URL in this engine's syntax, shown as a template in URL mode. */
	example: string;
	defaultPort?: number;
	/** Absent when the engine has no SSL/TLS switch. */
	tls?: { param: string } | { scheme: string };
	/** What the URL path names, when not a database. */
	databaseLabel?: string;
}

const kindOf = (traits: ProtocolTraits): FieldsKind =>
	"defaultPort" in traits
		? "server"
		: "file" in traits
			? "file"
			: traits.service
				? "service"
				: "hosted";

/** Every scheme with an example URL, in `DATABASE_ENGINES` order. */
export const FORM_ENGINES: readonly FormEngine[] = DATABASE_TYPES.flatMap((type) => {
	const { label, protocols } = DATABASE_ENGINES[type];
	const entries: [string, ProtocolTraits][] = Object.entries(protocols);

	return entries.flatMap(([scheme, traits]) =>
		traits.example
			? [
					{
						...traits,
						scheme,
						label: traits.label ?? label,
						kind: kindOf(traits),
						example: traits.example,
					},
				]
			: [],
	);
});

/**
 * Driver texts that say the server refuses a connection without TLS: PostgreSQL's `pg_hba.conf`
 * refusal, MySQL's `require_secure_transport`, and the wording other servers and proxies use.
 */
const TLS_REQUIRED =
	/no pg_hba\.conf entry .*no encryption|insecure transport are prohibited|SSL (?:connection )?is required|requires? (?:an? )?(?:SSL|TLS|encrypted)/i;

/**
 * `url` with SSL turned on the way the Fields form's switch does (`sslmode=require`,
 * `rediss://`), when `error` says the server only accepts SSL; `undefined` otherwise, or when the
 * engine has no switch or the URL already turned it on.
 */
export const sslRetryUrl = (url: string, error: string): string | undefined => {
	if (!TLS_REQUIRED.test(error)) return undefined;
	const [, typed = "", rest = ""] = url.match(/^([a-z][a-z0-9+.-]*):\/\/(.*)$/is) ?? [];
	const dbType = dbTypeFromProtocol(typed.toLowerCase());

	const tls = FORM_ENGINES.find(
		(engine) => engine.tls && dbTypeFromProtocol(engine.scheme) === dbType,
	)?.tls;

	if (!dbType || !tls) return undefined;

	if ("scheme" in tls) {
		return typed.toLowerCase() === tls.scheme ? undefined : `${tls.scheme}://${rest}`;
	}

	const [key] = tls.param.split("=");
	const existing = new RegExp(`([?&])${key}=[^&#]*`, "i");

	const next = existing.test(url)
		? url.replace(existing, `$1${tls.param}`)
		: `${url}${url.includes("?") ? "&" : "?"}${tls.param}`;

	return next === url ? undefined : next;
};

export interface ConnectionFields {
	host: string;
	port: string;
	user: string;
	password: string;
	database: string;
	tls: boolean;
	/** A file engine's path, as the server sees it. */
	file: string;
	/** A hosted database's API token. */
	token: string;
}

export const EMPTY_FIELDS: ConnectionFields = {
	host: "",
	port: "",
	user: "",
	password: "",
	database: "",
	tls: false,
	file: "",
	token: "",
};

const enc = encodeURIComponent;

/**
 * The connection URL the fields describe. Credentials and the database are percent-encoded so
 * `@`, `#`, `?` and `/` stay part of them; a file path is passed as typed, since the server reads
 * it unparsed. An empty port leaves the scheme's default.
 */
export const buildConnectionUrl = (engine: FormEngine, f: ConnectionFields): string => {
	const query = (params: [string, string][]) => {
		const set = params.filter(([, value]) => value);

		return set.length ? `?${set.map(([key, value]) => `${key}=${enc(value)}`).join("&")}` : "";
	};

	switch (engine.kind) {
		case "file":
			return `${engine.scheme}://${f.file.trim()}`;
		case "hosted":
			return `${engine.scheme}://${f.host.trim()}${query([["authToken", f.token]])}`;
		case "service":
			return `${engine.scheme}://${enc(f.host.trim())}/${enc(f.database.trim())}${query([["authToken", f.token]])}`;
		case "server": {
			const tls = f.tls ? engine.tls : undefined;
			const scheme = tls && "scheme" in tls ? tls.scheme : engine.scheme;
			const credentials = f.password ? `${enc(f.user)}:${enc(f.password)}` : enc(f.user);
			const auth = credentials ? `${credentials}@` : "";
			const port = f.port.trim() ? `:${f.port.trim()}` : "";
			const database = f.database.trim() ? `/${enc(f.database.trim())}` : "";
			const params = tls && "param" in tls ? `?${tls.param}` : "";

			return `${scheme}://${auth}${f.host.trim() || "localhost"}${port}${database}${params}`;
		}
	}
};

/** Whether the fields are enough to try connecting; a server host defaults to localhost. */
export const canConnect = (engine: FormEngine, f: ConnectionFields) => {
	if (engine.kind === "file") return Boolean(f.file.trim());

	if (engine.kind === "service") return Boolean(f.host.trim() && f.database.trim());

	if (engine.kind === "hosted") return Boolean(f.host.trim());

	return true;
};
