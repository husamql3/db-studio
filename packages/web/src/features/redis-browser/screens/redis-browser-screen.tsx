import {
	KEY_DETAILS_PAGE_SIZE,
	type KeyActionSchemaType,
	type KeyDetailsResultSchemaType,
	redisKeyParam,
} from "@db-studio/shared/types";
import { Alert } from "@db-studio/ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@db-studio/ui/alert-dialog";
import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import { DatabaseZap, Plus } from "lucide-react";
import { useQueryState } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { getRedisStringChunk } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { openInRunner } from "@/stores/runner-request.store";
import { CONSTANTS } from "@/utils/constants";
import { downloadBlob } from "@/utils/download-blob";
import { RedisCreateKeySheet } from "../components/redis-create-key-sheet";
import { RedisKeyHeader } from "../components/redis-key-header";
import {
	type RedisAct,
	RedisValueEditor,
	type StreamDirection,
} from "../components/redis-value-editors";
import { useRedisKey, useRedisKeyMutations } from "../hooks/use-redis-browser";
import { redisReadCommand } from "../lib/redis-key-types";
import { bytesFromBase64Url, redisValueText } from "../lib/redis-value-codec";

type CollectionEntry = Extract<
	KeyDetailsResultSchemaType["value"],
	{ entries: unknown[] }
>["entries"][number];

/** The first page of a key with the entries of every later page appended. */
const mergePages = (pages: KeyDetailsResultSchemaType[]): KeyDetailsResultSchemaType => {
	const [first] = pages;

	if (pages.length === 1 || !("entries" in first.value)) return first;

	return {
		...first,
		// SAFETY: every page of a key has the first page's kind, so the entries have its entry type.
		value: {
			...first.value,
			entries: pages.flatMap((page): CollectionEntry[] =>
				"entries" in page.value ? page.value.entries : [],
			),
		} as KeyDetailsResultSchemaType["value"],
	};
};

/** The selected key, and the create-key sheet that the sidebar, this screen and the palette open. */
export const RedisBrowserScreen = () => (
	<>
		<RedisKeyScreen />
		<RedisCreateKeySheet />
	</>
);

const RedisKeyScreen = () => {
	const { selectedDatabase } = useDatabaseStore();
	const { openOverlay, closeOverlay, isOverlayOpen } = useOverlayStore();
	const [selectedKey, setSelectedKey] = useQueryState(CONSTANTS.REDIS_KEY);
	const [fullKey, setFullKey] = useState<string | null>(null);
	const [reverseStreamKey, setReverseStreamKey] = useState<string | null>(null);

	const streamDirection: StreamDirection =
		reverseStreamKey === selectedKey ? "backward" : "forward";

	const query = useRedisKey(selectedKey, fullKey === selectedKey, streamDirection);
	const { applyAction, deleteKey, isPending } = useRedisKeyMutations();
	const pages = query.data?.pages;
	const detail = pages?.[0];

	const [conflictOperation, setConflictOperation] = useState<
		KeyActionSchemaType["operation"] | null
	>(null);

	const label = detail ? redisValueText(detail.key) : "";
	const command = detail ? redisReadCommand(detail) : null;
	const mergedDetail = useMemo(() => pages && mergePages(pages), [pages]);

	const loadedCount =
		mergedDetail && "entries" in mergedDetail.value ? mergedDetail.value.entries.length : null;

	const act: RedisAct = async (operation, force = false) => {
		if (!selectedKey || !detail) return false;

		const result = await applyAction(selectedKey, {
			expectedRevision: detail.revision,
			force,
			operation,
		});

		if (result instanceof Error) {
			if (result.status === 409) setConflictOperation(operation);

			return false;
		}

		setConflictOperation(null);

		if (result.deleted) setSelectedKey(null);
		else if (redisKeyParam(result.key.base64) !== selectedKey)
			setSelectedKey(redisKeyParam(result.key.base64));

		return true;
	};

	const downloadOriginalString = async () => {
		if (!selectedKey || !detail || detail.type !== "string") return;
		const chunks: Uint8Array[] = [];
		let offset = 0;
		let hasMore = true;

		while (hasMore) {
			const response = await getRedisStringChunk({
				db: selectedDatabase ?? "",
				key: selectedKey,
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

		const size = chunks.reduce((total, chunk) => total + chunk.length, 0);
		const bytes = new Uint8Array(size);
		let position = 0;

		for (const chunk of chunks) {
			bytes.set(chunk, position);
			position += chunk.length;
		}

		downloadBlob(
			new Blob([bytes]),
			`${detail.key.utf8?.replaceAll(/[^\w.-]+/g, "_") || "redis-value"}.bin`,
		);
	};

	if (!selectedKey)
		return (
			<main className="flex flex-1 items-center justify-center bg-background font-mono">
				<div className="max-w-sm text-center">
					<DatabaseZap className="mx-auto mb-3 size-5 text-muted-foreground" />
					<h1 className="text-sm font-medium text-foreground">No key selected</h1>
					<p className="mt-1 text-xs leading-5 text-muted-foreground">
						Select a key from the navigator or create one to inspect its value.
					</p>
					<Button
						variant="outline"
						className="mt-3"
						onClick={() => openOverlay("redis-browser.create-key")}
					>
						<Plus /> Create key
					</Button>
				</div>
			</main>
		);

	if (query.isLoading)
		return (
			<main className="flex flex-1 items-center justify-center">
				<Spinner />
			</main>
		);

	if (query.error || !detail || !mergedDetail)
		return (
			<main className="flex flex-1 items-center justify-center bg-background p-4">
				<div className="w-full max-w-md text-center">
					<Alert
						variant="error"
						title="Unable to load key"
						message={query.error?.message ?? "The key no longer exists."}
						className="rounded-sm text-start"
					/>
					<Button
						variant="outline"
						className="mt-4"
						onClick={() => setSelectedKey(null)}
					>
						Back to keyspace
					</Button>
				</div>
			</main>
		);

	const remaining =
		mergedDetail.length !== null && loadedCount !== null
			? Math.max(0, mergedDetail.length - loadedCount)
			: null;

	return (
		<main className="flex min-h-0 flex-1 flex-col bg-background font-mono">
			<RedisKeyHeader
				detail={detail}
				label={label}
				loadedCount={loadedCount}
				fetchedAt={query.dataUpdatedAt}
				isFetching={query.isFetching}
				pending={isPending}
				command={command}
				act={act}
				onRefresh={() => query.refetch()}
				onOpenRunner={() => command && openInRunner(command)}
				onDelete={() => openOverlay("redis-browser.delete-key")}
			/>
			<AlertDialog
				open={isOverlayOpen("redis-browser.delete-key")}
				onOpenChange={(open) => {
					if (!open) closeOverlay("redis-browser.delete-key");
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete key</AlertDialogTitle>
						<AlertDialogDescription>
							Are you sure you want to delete{" "}
							<code className="break-all text-foreground">{label || "(empty key)"}</code>? This
							action cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							onClick={async () => {
								if (await deleteKey(selectedKey, detail.revision)) setSelectedKey(null);
							}}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
			{conflictOperation && (
				<div className="grid gap-2 border-b border-border p-2 sm:grid-cols-[1fr_auto] sm:items-center">
					<Alert
						variant="warning"
						title="Revision conflict"
						message="This key changed on the server. Reload it or overwrite with the pending change."
						className="rounded-sm py-2"
					/>
					<div className="flex gap-2">
						<Button
							variant="outline"
							onClick={() => {
								setConflictOperation(null);
								query.refetch();
							}}
						>
							Reload
						</Button>
						<Button
							disabled={isPending}
							onClick={() => act(conflictOperation, true)}
						>
							Overwrite
						</Button>
					</div>
				</div>
			)}
			<div className="min-h-0 flex-1 overflow-auto">
				<section className="p-3">
					<RedisValueEditor
						key={detail.key.base64}
						detail={mergedDetail}
						act={act}
						pending={isPending}
						onLoadFull={() => setFullKey(selectedKey)}
						onDownload={() => {
							toast.promise(downloadOriginalString(), {
								loading: "Downloading original Redis bytes…",
								success: "Redis value downloaded",
								error: (error: Error) => error.message || "Download failed",
							});
						}}
						streamDirection={streamDirection}
						onStreamDirectionChange={(direction) =>
							setReverseStreamKey(direction === "backward" ? selectedKey : null)
						}
					/>
					{query.hasNextPage && (
						<Button
							variant="outline"
							className="mt-3 w-full"
							onClick={() => query.fetchNextPage()}
							disabled={query.isFetchingNextPage}
						>
							{query.isFetchingNextPage
								? "Loading…"
								: detail.type === "stream" && streamDirection === "backward"
									? `Load ${KEY_DETAILS_PAGE_SIZE} older entries`
									: `Load next ${KEY_DETAILS_PAGE_SIZE}${remaining !== null ? ` (${remaining.toLocaleString()} remaining)` : ""}`}
						</Button>
					)}
				</section>
			</div>
		</main>
	);
};
