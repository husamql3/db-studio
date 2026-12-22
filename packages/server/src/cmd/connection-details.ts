import {
	DATABASE_ENGINES,
	type DatabaseTypeSchema,
	type ProtocolTraits,
} from "@db-studio/shared/types";
import { parseConnectionUrl } from "@/connection-url.js";

/** What the CLI names while it connects; `null` for a URL that does not parse. */
export const getDatabaseConnectionDetails = (
	databaseUrl: string,
): { type: DatabaseTypeSchema; name: string; destination: string } | null => {
	let url: ReturnType<typeof parseConnectionUrl>;

	try {
		url = parseConnectionUrl(databaseUrl);
	} catch {
		return null;
	}

	const { dbType: type, scheme, file, host, port } = url;
	const { label: name } = DATABASE_ENGINES[type];
	const protocols: Readonly<Record<string, ProtocolTraits>> = DATABASE_ENGINES[type].protocols;
	const traits = protocols[scheme];

	if (file !== null) return { type, name, destination: "local file" };

	if (traits && "service" in traits && traits.service) {
		return { type, name, destination: traits.service };
	}

	return { type, name, destination: port ? `${host}:${port}` : host };
};
