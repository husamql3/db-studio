import { toast } from "sonner";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { randomUuid } from "@/utils/random-uuid";

const STORAGE_KEY = "dbstudio-queries";

type Query = {
	id: string;
	name: string;
	description?: string;
	query: string;
	isFavorite: boolean;
	folderId?: string;
};

type QueryFolder = {
	id: string;
	name: string;
	isExpanded: boolean;
	isFavorite: boolean;
};

type QueriesStore = {
	folders: QueryFolder[];
	queries: Query[];

	/** Adds an expanded folder and returns its id. */
	addFolder: (name: string) => string;
	updateFolder: (id: string, updates: Partial<QueryFolder>) => void;
	deleteFolder: (id: string) => void;
	toggleFolder: (id: string) => void;

	/** Saves a new query and returns its id. */
	addQuery: (query?: string, options?: { name?: string; folderId?: string }) => string;
	updateQuery: (id: string, updates: Partial<Query>) => void;
	deleteQuery: (id: string) => void;
	moveQuery: (queryId: string, folderId?: string) => void;
	toggleFavorite: (id: string) => void;

	getQueriesByFolder: (folderId?: string) => Query[];
	getFavoriteQueries: () => Query[];
	getQuery: (id: string) => Query | undefined;
};

/** Favorites show under Favorites, not in the folder they are filed in. */
const isListedIn = (query: Query, folderId: string | undefined) =>
	query.folderId === folderId && !query.isFavorite;

export const useQueriesStore = create<QueriesStore>()(
	persist(
		(set, get) => ({
			folders: [],
			queries: [],

			addFolder: (name) => {
				const id = randomUuid();
				set((state) => ({
					folders: [...state.folders, { id, name, isExpanded: true, isFavorite: false }],
				}));

				return id;
			},

			updateFolder: (id, updates) =>
				set((state) => ({
					folders: state.folders.map((f) => (f.id === id ? { ...f, ...updates } : f)),
				})),

			// Takes the queries the folder lists; its favorites stay, out of any folder.
			deleteFolder: (id) =>
				set((state) => ({
					folders: state.folders.filter((f) => f.id !== id),
					queries: state.queries
						.filter((q) => !isListedIn(q, id))
						.map((q) => (q.folderId === id ? { ...q, folderId: undefined } : q)),
				})),

			toggleFolder: (id) =>
				set((state) => ({
					folders: state.folders.map((f) =>
						f.id === id ? { ...f, isExpanded: !f.isExpanded } : f,
					),
				})),

			addQuery: (query = "", { name, folderId } = {}) => {
				const newId = randomUuid();

				const newQuery: Query = {
					id: newId,
					name: name ?? "Untitled Query",
					query,
					isFavorite: false,
					folderId,
				};

				set((state) => ({
					queries: [...state.queries, newQuery],
				}));

				return newId;
			},

			updateQuery: (id, updates) =>
				set((state) => ({
					queries: state.queries.map((q) => (q.id === id ? { ...q, ...updates } : q)),
				})),

			deleteQuery: (id) =>
				set((state) => ({
					queries: state.queries.filter((q) => q.id !== id),
				})),

			moveQuery: (queryId, folderId) =>
				set((state) => ({
					queries: state.queries.map((q) => (q.id === queryId ? { ...q, folderId } : q)),
				})),

			toggleFavorite: (id) =>
				set((state) => ({
					queries: state.queries.map((q) =>
						q.id === id ? { ...q, isFavorite: !q.isFavorite } : q,
					),
				})),

			getQueriesByFolder: (folderId) => {
				const state = get();

				return state.queries
					.filter((q) => isListedIn(q, folderId))
					.sort((a, b) => a.name.localeCompare(b.name));
			},

			getFavoriteQueries: () => {
				const state = get();

				return state.queries
					.filter((q) => q.isFavorite)
					.sort((a, b) => a.name.localeCompare(b.name));
			},

			getQuery: (id) => {
				const state = get();

				return state.queries.find((q) => q.id === id);
			},
		}),
		{ name: STORAGE_KEY },
	),
);

/** Adds the query to the favorites, or takes it out, and says which. */
export const toggleFavoriteQuery = (id: string) => {
	const { toggleFavorite, getQuery } = useQueriesStore.getState();
	toggleFavorite(id);
	toast.success(getQuery(id)?.isFavorite ? "Query favorited" : "Query unfavorited");
};

// Another tab saved queries: reload them, or this tab's next save would drop that tab's work.
window.addEventListener("storage", (event) => {
	if (event.key === STORAGE_KEY) void useQueriesStore.persist.rehydrate();
});
