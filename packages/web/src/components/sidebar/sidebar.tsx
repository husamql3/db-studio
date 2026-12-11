import { SidebarContentQueriesList } from "@/components/sidebar/sidebar-content-queries-list";
import { SidebarContentTablesList } from "@/components/sidebar/sidebar-content-tables-list";
import { SidebarFooter } from "@/components/sidebar/sidebar-footer";
import { SidebarWrapper } from "@/components/sidebar/sidebar-wrapper";
import { RedisKeySidebar } from "@/features/redis-browser";
import { SidebarContentRoutinesList } from "@/features/routines";
import { useIsKeyValue } from "@/hooks/use-is-key-value";
import { useSection } from "@/lib/sections";

export const Sidebar = () => {
	const isKeyValue = useIsKeyValue();
	const sidebar = useSection()?.sidebar;

	return (
		<SidebarWrapper>
			{sidebar === "queries" ? (
				<SidebarContentQueriesList />
			) : sidebar === "routines" ? (
				<SidebarContentRoutinesList />
			) : isKeyValue ? (
				<RedisKeySidebar />
			) : (
				<SidebarContentTablesList />
			)}
			<SidebarFooter />
		</SidebarWrapper>
	);
};
