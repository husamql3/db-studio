import { createFileRoute } from "@tanstack/react-router";
import { SchemaScreen } from "@/features/schema";
import { tableSearch } from "@/lib/sections";

export const Route = createFileRoute("/_pathlessLayout/schema/$table")({
	validateSearch: tableSearch,
	component: RouteComponent,
});

function RouteComponent() {
	const { table } = Route.useParams();
	const { tableSchema } = Route.useSearch();

	return (
		<main className="flex-1 flex flex-col overflow-hidden">
			<SchemaScreen
				tableName={table}
				schemaName={tableSchema}
			/>
		</main>
	);
}
