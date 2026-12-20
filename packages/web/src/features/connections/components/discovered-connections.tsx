import {
	DATABASE_ENGINES,
	type DiscoveredConnectionSchemaType,
} from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { useConnect, useDiscoveredConnections } from "../hooks/use-connections";

type FoundServer = Extract<DiscoveredConnectionSchemaType, { kind: "port" }>;

/** Where a server found on a default port listens; the address the server probed. */
export const FOUND_SERVER_HOST = "127.0.0.1";

/**
 * One chip per database the server found: a `.env` URL or a database file connects on click; a
 * server on a default port fills in the Fields form, since its password is not known.
 */
export const DiscoveredConnections = ({
	onPickServer,
}: {
	onPickServer: (server: FoundServer) => void;
}) => {
	const { discovered } = useDiscoveredConnections();
	const { connectDiscovered, isConnectingDiscovered } = useConnect();

	if (discovered.length === 0) return null;

	return (
		<section
			aria-label="Found on this machine"
			className="flex flex-wrap items-center gap-1"
		>
			<span className="mr-1 text-xs text-muted-foreground">Found</span>
			{discovered.map((found) => {
				const engine = DATABASE_ENGINES[found.dbType].label;

				return found.kind === "url" ? (
					<Button
						key={found.id}
						type="button"
						variant="outline"
						size="xs"
						disabled={isConnectingDiscovered}
						title={`${found.envFile ? `${found.envFile}: ` : ""}${found.maskedUrl}`}
						onClick={() => void connectDiscovered(found)}
					>
						{found.label}
						<span className="text-muted-foreground">{engine}</span>
					</Button>
				) : (
					<Button
						key={found.scheme}
						type="button"
						variant="outline"
						size="xs"
						title={`${engine} is listening on port ${found.port}. Fill in its credentials.`}
						onClick={() => onPickServer(found)}
					>
						{FOUND_SERVER_HOST}:{found.port}
						<span className="text-muted-foreground">{engine}</span>
					</Button>
				);
			})}
		</section>
	);
};
