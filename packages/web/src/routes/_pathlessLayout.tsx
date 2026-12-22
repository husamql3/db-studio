import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { NavRail } from "@/components/nav-rail";
import { Sidebar } from "@/components/sidebar/sidebar";
import { SampleDatabaseGuide } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useSidebar } from "@/hooks/use-sidebar";
import { homePath, useSection } from "@/lib/sections";

export const Route = createFileRoute("/_pathlessLayout")({
	component: RouteComponent,
});

function RouteComponent() {
	const engine = useDatabaseEngine();
	const section = useSection();

	const { mode, width } = useSidebar();

	if (engine && section && !section.appliesTo(engine)) {
		return <Navigate to={homePath(engine)} />;
	}

	const hasSidebar = Boolean(section?.sidebar);

	return (
		<div className="bg-background text-foreground w-dvw flex h-dvh max-h-dvh overflow-hidden relative">
			<NavRail />
			{hasSidebar && <Sidebar />}

			<div
				className="rail-content relative flex-1 flex flex-col h-full overflow-hidden"
				style={{
					marginLeft: hasSidebar && mode === "pinned" ? `${width}px` : "0",
				}}
			>
				<SampleDatabaseGuide />
				<Outlet />
			</div>
		</div>
	);
}
