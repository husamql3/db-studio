import { Separator } from "@db-studio/ui/separator";
import { useState } from "react";
import { useQueriesStore } from "../stores/queries.store";
import { QueryFolder, QueryGroupHeader } from "./query-folder";
import { QueryHistoryList } from "./query-history-list";
import { SavedQueryItem } from "./saved-query-item";

export const SavedQueriesList = ({ search }: { search: string }) => {
	const { folders, queries, getFavoriteQueries, getQueriesByFolder } = useQueriesStore();
	const [favoritesExpanded, setFavoritesExpanded] = useState(true);
	const [queriesExpanded, setQueriesExpanded] = useState(true);

	const favoriteQueries = getFavoriteQueries();
	const needle = search.trim().toLowerCase();

	if (needle) {
		const filteredQueries = queries.filter((q) => q.name.toLowerCase().includes(needle));

		if (filteredQueries.length === 0) {
			return (
				<div className="flex-1 overflow-y-auto p-4">No queries match “{search.trim()}”</div>
			);
		}

		return (
			<div className="flex-1 overflow-y-auto">
				{filteredQueries.map((query) => (
					<SavedQueryItem
						key={query.id}
						id={query.id}
					/>
				))}
			</div>
		);
	}

	return (
		<div className="flex-1 overflow-y-auto">
			<QueryGroupHeader
				name="Favorites"
				isExpanded={favoritesExpanded}
				onClick={() => setFavoritesExpanded(!favoritesExpanded)}
				count={favoriteQueries.length}
			/>

			{favoritesExpanded &&
				favoriteQueries.map((query) => (
					<SavedQueryItem
						key={query.id}
						id={query.id}
					/>
				))}

			<Separator className="bg-sidebar-border" />

			<QueryGroupHeader
				name="Queries"
				isExpanded={queriesExpanded}
				onClick={() => setQueriesExpanded(!queriesExpanded)}
				count={queries.filter((q) => !q.isFavorite).length}
			/>

			{queriesExpanded && (
				<>
					{folders.map((folder) => {
						const folderQueries = getQueriesByFolder(folder.id);

						return (
							<div key={folder.id}>
								<QueryFolder
									folderId={folder.id}
									name={folder.name}
									isExpanded={folder.isExpanded}
									count={folderQueries.length}
								/>
								{folder.isExpanded &&
									folderQueries.map((query) => (
										<SavedQueryItem
											key={query.id}
											id={query.id}
											isNested
										/>
									))}
							</div>
						);
					})}

					{getQueriesByFolder(undefined).map((query) => (
						<SavedQueryItem
							key={query.id}
							id={query.id}
						/>
					))}
				</>
			)}

			<Separator className="bg-sidebar-border" />

			<QueryHistoryList />
		</div>
	);
};
