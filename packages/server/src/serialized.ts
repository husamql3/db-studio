/**
 * Runs what is passed to the returned function one call at a time, in call order. A call that
 * fails does not stop the ones queued after it.
 */
export const serialized = () => {
	let tail: Promise<unknown> = Promise.resolve();

	return <T>(run: () => Promise<T>): Promise<T> => {
		const result = tail.then(run);
		tail = result.catch(() => {});

		return result;
	};
};
