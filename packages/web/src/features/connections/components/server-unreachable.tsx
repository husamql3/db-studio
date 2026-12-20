import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";

/** Shown while the DB Studio server cannot be reached; `useConnections` keeps trying. */
export const ServerUnreachable = ({
	isReconnecting,
	onRetry,
}: {
	isReconnecting: boolean;
	onRetry: () => void;
}) => (
	<div className="flex flex-col items-center justify-center h-screen gap-3 text-center">
		<p className="text-destructive font-medium">Cannot reach the DB Studio server</p>
		<p className="text-muted-foreground text-sm max-w-sm">
			Check that DB Studio is still running. This page reconnects on its own.
		</p>
		<div
			className="flex h-4 items-center gap-2 text-muted-foreground text-xs"
			aria-live="polite"
		>
			{isReconnecting ? (
				<>
					<Spinner
						size="size-3"
						color="bg-muted-foreground"
					/>
					Reconnecting…
				</>
			) : (
				"Trying again every few seconds"
			)}
		</div>
		<Button
			type="button"
			variant="outline"
			onClick={onRetry}
		>
			Retry
		</Button>
	</div>
);
