import { useState } from "react";
import { SavedQueriesList } from "./saved-queries-list";
import { SavedQueriesSearch } from "./saved-queries-search";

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
