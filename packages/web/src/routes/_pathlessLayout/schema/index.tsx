import { createFileRoute } from "@tanstack/react-router";
import { NoTableSelected } from "@/components/table-sub-screen";

export const Route = createFileRoute("/_pathlessLayout/schema/")({
	component: () => <NoTableSelected subject="schema" />,
});
