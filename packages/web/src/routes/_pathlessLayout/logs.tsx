import { createFileRoute } from "@tanstack/react-router";
import { LogsScreen } from "@/features/logs";

export const Route = createFileRoute("/_pathlessLayout/logs")({
	component: LogsScreen,
});
