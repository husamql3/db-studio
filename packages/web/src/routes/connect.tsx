import { createFileRoute } from "@tanstack/react-router";
import { ConnectScreen } from "@/features/connections";

export const Route = createFileRoute("/connect")({
	// `open` names a saved connection to open on arrival: "Open in new tab" lands here.
	validateSearch: (search: Record<string, unknown>): { open?: string } =>
		typeof search.open === "string" ? { open: search.open } : {},
	component: RouteComponent,
});

function RouteComponent() {
	const { open } = Route.useSearch();

	return <ConnectScreen openId={open} />;
}
