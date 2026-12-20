import { useState } from "react";

/**
 * A local draft that resets to `server` whenever `version` changes, so a refetch of the same
 * value keeps what the user typed.
 */
export const useSyncedDraft = <T>(server: T, version: string): [T, (next: T) => void] => {
	const [draft, setDraft] = useState(server);
	const [synced, setSynced] = useState(version);

	if (synced !== version) {
		setSynced(version);
		setDraft(server);
	}

	return [draft, setDraft];
};
