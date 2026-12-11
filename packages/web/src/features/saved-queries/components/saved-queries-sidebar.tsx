import { useState } from "react";
import { SavedQueriesList } from "./saved-queries-list";
import { SavedQueriesSearch } from "./saved-queries-search";

/** The runner sidebar's saved queries: add buttons, a search, and the folders or the matches. */
export const SavedQueriesSidebar = () => {
	// Here, not in the URL: saved-query links replace the whole search.
	const [search, setSearch] = useState("");

	return (
		<>
			<SavedQueriesSearch
				search={search}
				onSearchChange={setSearch}
			/>
			<SavedQueriesList search={search} />
		</>
	);
};
