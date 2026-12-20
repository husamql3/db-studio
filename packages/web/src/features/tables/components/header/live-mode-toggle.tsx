import { Button } from "@db-studio/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { cn } from "@db-studio/ui/utils";
import { useCallback } from "react";
import { useLiveModeStore } from "../../stores/live-mode.store";

export const LiveModeToggle = () => {
	const { isLive, status, isPulsing, setLive } = useLiveModeStore();

	const handleToggle = useCallback(() => {
		setLive(!isLive);
	}, [isLive, setLive]);

	let tooltipText = "Live mode: Automatic updates (Off)";

	if (status === "paused") {
		tooltipText = "Live mode paused while editing. Click to resume.";
	} else if (isLive && status === "healthy") {
		tooltipText = "Live mode: Active";
	} else if (isLive && status === "disconnected") {
		tooltipText = "Live mode: Disconnected. Attempting to reconnect...";
	} else if (status === "disconnected") {
		tooltipText = "Live mode stopped: the database is not responding. Click to resume.";
	}

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					size="segment"
					type="button"
					variant="ghost"
					onClick={handleToggle}
					aria-label="Toggle Live mode"
					aria-pressed={isLive}
					data-active={isLive}
					className={cn(
						"border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60",
						isLive && "text-foreground",
					)}
				>
					<span className="relative flex size-2 items-center justify-center">
						{isLive && status === "healthy" && isPulsing && (
							<span
								data-testid="live-pulse-indicator"
								className="absolute inline-flex size-3.5 rounded-full bg-emerald-400 opacity-75 animate-ping"
							/>
						)}
						<span
							data-testid="live-status-dot"
							className={cn("relative inline-flex size-2 rounded-full transition-colors", {
								"bg-emerald-500": isLive && status === "healthy",
								"bg-amber-500": isLive && status === "disconnected",
								"bg-amber-400": !isLive && status === "paused",
								"bg-destructive": !isLive && status === "disconnected",
								"bg-muted-foreground/40":
									!isLive && status !== "paused" && status !== "disconnected",
							})}
						/>
					</span>
					<span>Live</span>
					{status === "paused" && (
						<span className="text-[10px] text-amber-500 font-normal">(Paused)</span>
					)}
					{!isLive && status === "disconnected" && (
						<span className="text-[10px] text-destructive font-normal">(Stopped)</span>
					)}
				</Button>
			</TooltipTrigger>
			<TooltipContent side="bottom">{tooltipText}</TooltipContent>
		</Tooltip>
	);
};
