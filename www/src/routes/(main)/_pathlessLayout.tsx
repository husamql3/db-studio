import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SiteShell } from "@/components/header";

export const Route = createFileRoute("/(main)/_pathlessLayout")({
	component: () => (
		<SiteShell>
			<Outlet />
		</SiteShell>
	),
});
