import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import { RotateCw, X } from "lucide-react";
import { useStartupFailure } from "../hooks/use-connections";

/** The database URL from `.env` or the shell that did not open at startup, with Retry. */
export const StartupFailureBanner = () => {
	const { startupFailure, retry, isRetrying, dismiss } = useStartupFailure();

	if (!startupFailure) return null;

	return (
		<div
			role="alert"
			className="flex items-start gap-3 rounded-sm border border-destructive/40 px-3 py-2 text-xs"
		>
			<div className="min-w-0 flex-1 space-y-1">
				<p className="font-medium">Could not open {startupFailure.source}</p>
				<p
					className="truncate text-muted-foreground"
					title={startupFailure.maskedUrl}
				>
					{startupFailure.maskedUrl}
				</p>
				<p className="text-destructive">{startupFailure.message}</p>
			</div>
			<div className="flex shrink-0 items-center gap-1">
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isRetrying}
					onClick={() => void retry()}
				>
					{isRetrying ? <Spinner size="size-3" /> : <RotateCw />}
					Retry
				</Button>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label="Dismiss"
					onClick={() => void dismiss()}
				>
					<X />
				</Button>
			</div>
		</div>
	);
};
