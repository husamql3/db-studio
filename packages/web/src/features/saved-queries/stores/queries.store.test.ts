import { beforeEach, describe, expect, it } from "vitest";
import { useQueriesStore } from "./queries.store";

/*
 * Failure mode: a folder lists only its queries that are not favorites, and asks before deleting
 * only when it lists some. A folder whose queries are all favorites looks empty, is deleted
 * without a question, and used to take those favorites with it.
 */

describe("useQueriesStore", () => {
	beforeEach(() => useQueriesStore.setState({ folders: [], queries: [] }));

	it("deletes the queries a folder lists and keeps its favorites, out of any folder", () => {
		const { addFolder, addQuery, toggleFavorite, deleteFolder } = useQueriesStore.getState();
		const folderId = addFolder("Reports");
		const favorite = addQuery("SELECT 1", { folderId });
		addQuery("SELECT 2", { folderId });
		toggleFavorite(favorite);

		deleteFolder(folderId);

		const { folders, queries } = useQueriesStore.getState();
		expect(folders).toEqual([]);
		expect(queries.map(({ id, folderId }) => ({ id, folderId }))).toEqual([
			{ id: favorite, folderId: undefined },
		]);
	});
});
