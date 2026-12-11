import { Button } from "@db-studio/ui/button";
import { cn } from "@db-studio/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { AlignLeft, Heart, Save } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useQueriesStore } from "@/stores/queries.store";
import { useRunnerRequestStore } from "@/stores/runner-request.store";
import { QueryRunner, type QueryRunnerHandle } from "../components/query-runner";
import { useRunnerDraftStore } from "../stores/runner-draft.store";

const ACTION_CLASS =
	"border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60";

/** The `/runner` page: a saved query, or the scratchpad, plus queries sent from elsewhere. */
export const RunnerScreen = ({ queryId }: { queryId?: string }) => {
	const navigate = useNavigate();
	const runnerRef = useRef<QueryRunnerHandle>(null);
	const { getQuery, updateQuery, toggleFavorite, addQuery } = useQueriesStore();
	const saved = queryId ? getQuery(queryId) : undefined;
	const { draft, setDraft } = useRunnerDraftStore();
	const { request } = useRunnerRequestStore();

	useEffect(() => {
		// Read from the store, not the render: the request is taken exactly once.
		const pending = useRunnerRequestStore.getState().request;

		if (!pending) return;
		useRunnerRequestStore.setState({ request: null });
		runnerRef.current?.load(pending.query, pending.run);
	}, [request]);

	const save = (query: string) => {
		if (!query) return;

		if (queryId) {
			updateQuery(queryId, { query });
		} else {
			const newQueryId = addQuery(query);
			setDraft(null);
			void navigate({ to: "/runner/$queryId", params: { queryId: newQueryId } });
		}

		toast.success("Query saved");
	};

	const favorite = () => {
		if (!queryId) return;
		toggleFavorite(queryId);
		toast.success(saved?.isFavorite ? "Query unfavorited" : "Query favorited");
	};

	return (
		<QueryRunner
			// Another saved query is another document, with its own editor and result.
			key={queryId}
			ref={runnerRef}
			initialQuery={queryId ? saved?.query : (draft ?? undefined)}
			// The bare `/runner` scratchpad survives leaving the runner; saved queries are saved.
			onQueryChange={queryId ? undefined : setDraft}
			onSaveQuery={save}
		>
			{(query) => (
				<>
					<Button
						size="segment"
						type="button"
						variant="ghost"
						className={ACTION_CLASS}
						aria-label="Format the query"
						onClick={() => runnerRef.current?.format()}
					>
						Format <AlignLeft />
					</Button>

					<Button
						size="segment"
						type="button"
						variant="ghost"
						className={ACTION_CLASS}
						aria-label="Save the query"
						onClick={() => save(query)}
					>
						Save <Save />
					</Button>

					<Button
						size="segment"
						type="button"
						variant="ghost"
						className={ACTION_CLASS}
						aria-label="Favorite the query"
						onClick={favorite}
					>
						<Heart className={cn(saved?.isFavorite && "fill-current")} />
					</Button>

					{saved && query !== saved.query && (
						<span className="text-xs px-2 text-muted-foreground">Unsaved changes</span>
					)}
				</>
			)}
		</QueryRunner>
	);
};
