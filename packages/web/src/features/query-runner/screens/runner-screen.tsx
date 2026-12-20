import { Button } from "@db-studio/ui/button";
import { cn } from "@db-studio/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { AlignLeft, Heart, Save } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { toggleFavoriteQuery, useQueriesStore } from "@/features/saved-queries";
import { useActiveConnection } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { openInRunner, useRunnerRequestStore } from "@/stores/runner-request.store";
import { QueryRunner, type QueryRunnerHandle } from "../components/query-runner";
import { useRunnerDraftStore } from "../stores/runner-draft.store";
import { starterQuery } from "../utils/starter-query";

const ACTION_CLASS =
	"border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60";

export const RunnerScreen = ({ queryId }: { queryId?: string }) => {
	const navigate = useNavigate();
	const runnerRef = useRef<QueryRunnerHandle>(null);
	const { getQuery, updateQuery, addQuery } = useQueriesStore();
	const saved = queryId ? getQuery(queryId) : undefined;
	const { draft, setDraft } = useRunnerDraftStore();
	const { request } = useRunnerRequestStore();
	const dbType = useActiveConnection()?.dbType;
	const { tablesList } = useTablesList();
	// An untouched scratchpad opens on the first table's rows, swapped in when the tables arrive.
	const starter = dbType ? starterQuery(dbType, tablesList?.[0]) : undefined;
	// Read once: the scratchpad the user left, which no starter replaces.
	const [restoredDraft] = useState(draft);
	// Pinned on the first edit, so tables loading or changing later cannot replace typed text.
	const [editedStart, setEditedStart] = useState<{ query: string | undefined }>();
	const scratchpadQuery = editedStart ? editedStart.query : (restoredDraft ?? starter);

	// An example is on screen over the user's unsaved scratchpad, which its edits must not replace.
	const [preserveDraft, setPreserveDraft] = useState(false);

	const changeScratchpad = (text: string) => {
		setDraft(text);

		if (!editedStart && text !== scratchpadQuery) setEditedStart({ query: scratchpadQuery });
	};

	useEffect(() => {
		// Read from the store, not the render: the request is taken exactly once.
		const pending = useRunnerRequestStore.getState().request;

		if (!pending) return;
		useRunnerRequestStore.setState({ request: null });
		const keepDraft = pending.example && Boolean(useRunnerDraftStore.getState().draft);
		setPreserveDraft(keepDraft);

		if (!queryId && !keepDraft) changeScratchpad(pending.query);
		runnerRef.current?.load(pending.query, pending.run);
	}, [request, queryId, changeScratchpad]);

	const save = (query: string) => {
		if (!query) return;

		if (queryId) {
			updateQuery(queryId, { query });
		} else {
			const newQueryId = addQuery(query);

			if (!preserveDraft) setDraft(null);
			void navigate({ to: "/runner/$queryId", params: { queryId: newQueryId } });
		}

		toast.success("Query saved");
	};

	return (
		<main className="flex min-h-0 flex-1 flex-col">
			<QueryRunner
				// Another saved query is another document, with its own editor and result; the untouched
				// scratchpad is recreated when its starter query changes.
				key={queryId ?? `scratchpad:${scratchpadQuery}`}
				ref={runnerRef}
				initialQuery={queryId ? saved?.query : scratchpadQuery}
				// The bare `/runner` scratchpad survives leaving the runner; saved queries are saved.
				onQueryChange={queryId || preserveDraft ? undefined : changeScratchpad}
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

						{preserveDraft && draft && (
							<Button
								size="segment"
								type="button"
								variant="ghost"
								className={ACTION_CLASS}
								onClick={() => openInRunner(draft)}
							>
								Back to draft
							</Button>
						)}

						{saved && (
							<Button
								size="segment"
								type="button"
								variant="ghost"
								className={ACTION_CLASS}
								aria-label="Favorite the query"
								onClick={() => toggleFavoriteQuery(saved.id)}
							>
								<Heart className={cn(saved.isFavorite && "fill-current")} />
							</Button>
						)}

						{saved && query !== saved.query && (
							<span className="text-xs px-2 text-muted-foreground">Unsaved changes</span>
						)}
					</>
				)}
			</QueryRunner>
		</main>
	);
};
