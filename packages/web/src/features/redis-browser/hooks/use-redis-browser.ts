import {
	type CreateKeySchemaType,
	KEY_DETAILS_PAGE_SIZE,
	type KeyActionSchemaType,
	type KeyDetailsQuerySchemaType,
	type KeyDetailsResultSchemaType,
	type RedisKeyType,
} from "@db-studio/shared/types";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	applyRedisKeyAction,
	createRedisKey,
	deleteRedisKey,
	getRedisKey,
	getRedisStringChunk,
	scanRedisKeys,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { redisKeyBrowserKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { downloadBlob } from "@/utils/download-blob";
import { bytesFromBase64Url } from "../utils/redis-value-codec";

export const SELECTED_KEY_PARAM = "key";

export const useRedisKeys = ({
	search,
	exactPattern,
	type,
}: {
	search: string;
	exactPattern: boolean;
	type: RedisKeyType | null;
}) => {
	const { selectedDatabase } = useDatabaseStore();

	return useInfiniteQuery({
		queryKey: redisKeyBrowserKeys.list(selectedDatabase, search, exactPattern, type ?? ""),
		queryFn: async ({ pageParam }) => {
			const response = await scanRedisKeys({
				db: selectedDatabase,
				cursor: pageParam || undefined,
				limit: 100,
				search: search || undefined,
				exactPattern,
				type: type ?? undefined,
			});

			return response.data.data;
		},
		initialPageParam: "",
		getNextPageParam: (page) => page.nextCursor ?? undefined,
		enabled: selectedDatabase !== null,
		staleTime: Number.POSITIVE_INFINITY,
	});
};

export const useRedisKey = (
	key: string | null,
	full = false,
	direction: KeyDetailsQuerySchemaType["direction"] = "forward",
) => {
	const { selectedDatabase } = useDatabaseStore();

	return useInfiniteQuery({
		queryKey: redisKeyBrowserKeys.detail(selectedDatabase, key, full, direction),
		queryFn: async ({ pageParam }) => {
			const response = await getRedisKey({
				db: selectedDatabase,
				key: key ?? "",
				cursor: pageParam || undefined,
				limit: KEY_DETAILS_PAGE_SIZE,
				full,
				direction,
			});

			return response.data.data;
		},
		initialPageParam: "",
		getNextPageParam: (page) => page.nextCursor ?? undefined,
		enabled: selectedDatabase !== null && key !== null,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});
};

// The server answers 412 when the key changed since the revision the request names.
const revisionConflict = (error: ApiError) =>
	error.status === 412 ? ("conflict" as const) : undefined;

export const useRedisKeyMutations = () => {
	const { selectedDatabase } = useDatabaseStore();
	const queryClient = useQueryClient();

	const refresh = async () =>
		queryClient.invalidateQueries({ queryKey: redisKeyBrowserKeys.all });

	const createMutation = useMutation({
		mutationFn: (data: CreateKeySchemaType) =>
			createRedisKey({ db: selectedDatabase, data }).then((response) => response.data.data),
		onSuccess: refresh,
	});

	const actionMutation = useMutation({
		mutationFn: ({ key, data }: { key: string; data: KeyActionSchemaType }) =>
			applyRedisKeyAction({ db: selectedDatabase, key, data }).then(
				(response) => response.data.data,
			),
		onSuccess: refresh,
	});

	const deleteMutation = useMutation({
		mutationFn: ({
			key,
			expectedRevision,
			force,
		}: {
			key: string;
			expectedRevision: string;
			force: boolean;
		}) =>
			deleteRedisKey({ db: selectedDatabase, key, expectedRevision, force }).then(
				(response) => response.data.data,
			),
		onSuccess: refresh,
	});

	return {
		createKey: (data: CreateKeySchemaType) =>
			toast
				.promise(createMutation.mutateAsync(data), {
					loading: "Creating Redis key…",
					success: "Redis key created",
					error: (error: ApiError) => apiErrorMessage(error, "Redis operation failed"),
				})
				.unwrap()
				.then(
					() => true,
					() => false,
				),
		/** Never rejects: resolves to the result, "conflict" when the key changed since it was read, or undefined on another failure. */
		applyAction: (key: string, data: KeyActionSchemaType) =>
			toast
				.promise(actionMutation.mutateAsync({ key, data }), {
					loading: "Applying Redis change…",
					success: "Redis change applied",
					error: (error: ApiError) => apiErrorMessage(error, "Redis operation failed"),
				})
				.unwrap()
				.catch(revisionConflict),
		/** Never rejects: resolves to the result, "conflict" when the key changed since it was read, or undefined on another failure. */
		deleteKey: (key: string, expectedRevision: string, force: boolean) =>
			toast
				.promise(deleteMutation.mutateAsync({ key, expectedRevision, force }), {
					loading: "Deleting Redis key…",
					success: "Redis key deleted",
					error: (error: ApiError) => apiErrorMessage(error, "Redis operation failed"),
				})
				.unwrap()
				.catch(revisionConflict),
		isPending:
			createMutation.isPending || actionMutation.isPending || deleteMutation.isPending,
	};
};

/** Saves a string key's original bytes, read in chunks at the revision `detail` shows. */
export const useRedisStringDownload = () => {
	const { selectedDatabase } = useDatabaseStore();

	const download = async (key: string, detail: KeyDetailsResultSchemaType) => {
		const chunks: Uint8Array<ArrayBuffer>[] = [];
		let offset = 0;
		let hasMore = true;

		while (hasMore) {
			const response = await getRedisStringChunk({
				db: selectedDatabase,
				key,
				offset,
				expectedRevision: detail.revision,
			});

			const page = response.data.data;
			chunks.push(bytesFromBase64Url(page.chunk.base64));
			hasMore = page.hasMore;

			if (page.hasMore && (page.nextOffset === null || page.nextOffset <= offset)) {
				throw new Error("Redis download made no forward progress");
			}

			offset = page.nextOffset ?? offset;
		}

		downloadBlob(
			new Blob(chunks),
			`${detail.key.utf8?.replaceAll(/[^\w.-]+/g, "_") || "redis-value"}.bin`,
		);
	};

	return (key: string, detail: KeyDetailsResultSchemaType) =>
		toast.promise(download(key, detail), {
			loading: "Downloading original Redis bytes…",
			success: "Redis value downloaded",
			error: (error: ApiError) => apiErrorMessage(error, "Download failed"),
		});
};
