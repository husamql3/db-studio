import { dbTypeFromProtocol } from "@db-studio/shared/types";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConnectUrlForm } from "../components/connect-url-form";
import {
	DiscoveredConnections,
	FOUND_SERVER_HOST,
} from "../components/discovered-connections";
import { SavedConnectionsTable } from "../components/saved-connections-table";
import { StartupFailureBanner } from "../components/startup-failure-banner";
import { TrySampleDatabaseButton } from "../components/try-sample-database-button";
import { useConnect, useConnections } from "../hooks/use-connections";
import { FORM_ENGINES } from "../utils/connection-url";

/**
 * Opens the saved connection `openId` names once the list has loaded, so a tab opened on
 * `/connect?open=<id>` starts on that connection, kept in its own session storage. While the
 * server cannot be reached it waits for the list instead of reading an empty one as final.
 */
const useOpenRequestedConnection = (openId: string | undefined) => {
	const { connections, isLoading, isServerUnreachable } = useConnections();
	const { connectSaved } = useConnect();
	const [handledId, setHandledId] = useState<string>();

	useEffect(() => {
		if (!openId || isLoading || isServerUnreachable || handledId === openId) return;
		setHandledId(openId);
		const connection = connections.find((c) => c.id === openId);

		if (connection) void connectSaved(connection);
		else toast.error("That saved connection no longer exists");
	}, [openId, isLoading, isServerUnreachable, handledId, connections, connectSaved]);
};

/** The first page without a connection, and where every connection is managed. */
export const ConnectScreen = ({ openId }: { openId?: string }) => {
	const { active, connections } = useConnections();
	const activeName = connections.find((c) => c.id === active?.id)?.name;
	const [prefill, setPrefill] = useState<{ engineId: string; port: number }>();
	useOpenRequestedConnection(openId);

	return (
		<div className="flex h-dvh flex-col bg-background text-foreground">
			<header className="flex h-8 shrink-0 items-center gap-2 border-b px-3 text-xs">
				<img
					src="/favicon.png"
					alt=""
					className="size-4"
				/>
				<span className="font-medium">DB Studio</span>
				<span className="text-muted-foreground">v{import.meta.env.VITE_APP_VERSION}</span>
				{active && (
					<Link
						to="/"
						className="ml-auto flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
					>
						<ArrowLeft className="size-3.5" />
						Back to {activeName ?? "the open connection"}
					</Link>
				)}
			</header>
			<main className="flex-1 overflow-auto">
				<div className="mx-auto w-full max-w-3xl space-y-8 px-6 pb-16 pt-[10vh]">
					<StartupFailureBanner />
					<div className="space-y-3">
						<div className="flex items-end justify-between gap-3">
							<div className="space-y-1">
								<h1 className="text-sm font-semibold">Connect a database</h1>
								<p className="text-xs text-muted-foreground">
									Paste a connection URL, fill in its fields, or pick one you used before.
								</p>
							</div>
							{/* With no saved connections, the empty list offers it instead. */}
							{connections.length > 0 && <TrySampleDatabaseButton variant="ghost" />}
						</div>
						<ConnectUrlForm
							key={prefill && `${prefill.engineId}:${prefill.port}`}
							prefill={
								prefill && {
									engineId: prefill.engineId,
									fields: { host: FOUND_SERVER_HOST, port: String(prefill.port) },
								}
							}
						/>
					</div>
					<DiscoveredConnections
						onPickServer={({ dbType, port }) => {
							const engine = FORM_ENGINES.find((e) => dbTypeFromProtocol(e.scheme) === dbType);

							if (engine) setPrefill({ engineId: engine.id, port });
						}}
					/>
					<SavedConnectionsTable />
				</div>
			</main>
		</div>
	);
};
