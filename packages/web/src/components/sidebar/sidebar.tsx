import { SidebarContentQueriesList } from "@/components/sidebar/sidebar-content-queries-list";
import { SidebarContentTablesList } from "@/components/sidebar/sidebar-content-tables-list";
import { SidebarFooter } from "@/components/sidebar/sidebar-footer";
import { SidebarWrapper } from "@/components/sidebar/sidebar-wrapper";
import { RedisKeySidebar } from "@/features/redis-browser";
import { SidebarContentRoutinesList } from "@/features/routines";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { isKeyValue, useSection } from "@/lib/sections";

export const Sidebar = () => {
	const engine = useDatabaseEngine();
	const sidebar = useSection()?.sidebar;

	return (
		<SidebarWrapper>
			{sidebar === "queries" ? (
				<SidebarContentQueriesList />
			) : sidebar === "routines" ? (
				<SidebarContentRoutinesList />
			) : engine && isKeyValue(engine) ? (
				<RedisKeySidebar />
			) : (
				<SidebarContentTablesList />
			)}
			<SidebarFooter />
		</SidebarWrapper>
	);
};
