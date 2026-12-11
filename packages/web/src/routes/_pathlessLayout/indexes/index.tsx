import { createFileRoute } from "@tanstack/react-router";
import { NoTableSelected } from "@/components/table-sub-screen";

export const Route = createFileRoute("/_pathlessLayout/indexes/")({
	component: () => <NoTableSelected subject="indexes" />,
});
