import { createFileRoute } from "@tanstack/react-router";
import { TablesHomeScreen } from "@/features/tables";

export const Route = createFileRoute("/_pathlessLayout/table/")({
	component: TablesHomeScreen,
});
