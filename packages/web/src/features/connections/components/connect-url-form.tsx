import {
	DATABASE_ENGINES,
	dbTypeFromProtocol,
	pastedConnectionUrl,
} from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Checkbox } from "@db-studio/ui/checkbox";
import { Input } from "@db-studio/ui/input";
import { Kbd } from "@db-studio/ui/kbd";
import { Spinner } from "@db-studio/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { cn } from "@db-studio/ui/utils";
import { useRef, useState } from "react";
import { useConnect } from "../hooks/use-connections";
import { type ConnectionFields, FORM_ENGINES, sslRetryUrl } from "../utils/connection-url";
import { ConnectFieldsForm } from "./connect-fields-form";

/**
 * Paste a URL and press Enter, or switch to Fields to fill in host, credentials or a file. Either
 * way the URL is tested first; a failure shows under the form. Read-only opens it in a session
 * that refuses writes, for engines that have one.
 */
export const ConnectUrlForm = ({
	prefill,
}: {
	/** Opens on Fields with this engine and these fields, the password left to type. */
	prefill?: { engineId: string; fields: Partial<ConnectionFields> };
}) => {
	const [mode, setMode] = useState<"url" | "fields">(prefill ? "fields" : "url");
	const [url, setUrl] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const [readOnly, setReadOnly] = useState(false);
	/** The URL last tried, which Retry with SSL tries again with SSL on. */
	const [attempted, setAttempted] = useState("");

	const { connectUrl, cancelConnectUrl, isConnectingUrl, urlError, clearUrlError } =
		useConnect();

	const engine = dbTypeFromProtocol(
		pastedConnectionUrl(url).split("://")[0]?.toLowerCase() ?? "",
	);

	// Only the URL mode knows its engine before submit; the fields form picks its own.
	const noReadOnly = mode === "url" && engine && !DATABASE_ENGINES[engine].readOnly;

	const connect = (target: string) => {
		const targetEngine = dbTypeFromProtocol(
			pastedConnectionUrl(target).split("://")[0]?.toLowerCase() ?? "",
		);

		const canReadOnly = !targetEngine || DATABASE_ENGINES[targetEngine].readOnly;
		setAttempted(target);

		connectUrl({ url: target, readOnly: readOnly && canReadOnly });
	};

	const tlsRetryUrl = urlError
		? sslRetryUrl(pastedConnectionUrl(attempted), urlError)
		: undefined;

	return (
		<div className="space-y-2">
			<ToggleGroup
				type="single"
				variant="outline"
				size="sm"
				value={mode}
				onValueChange={(value) => {
					if (!value) return;
					setMode(value === "fields" ? "fields" : "url");
					clearUrlError();
				}}
				aria-label="Connect with"
			>
				<ToggleGroupItem value="url">URL</ToggleGroupItem>
				<ToggleGroupItem value="fields">Fields</ToggleGroupItem>
			</ToggleGroup>

			<div hidden={mode !== "url"}>
				<form
					onSubmit={(e) => {
						e.preventDefault();

						if (url.trim() && !isConnectingUrl) connect(url.trim());
					}}
				>
					<div className="flex h-8">
						<div className="relative h-full min-w-0 flex-1">
							<Input
								ref={inputRef}
								autoFocus
								variant="outline"
								value={url}
								onChange={(e) => {
									setUrl(e.target.value);
									clearUrlError();
								}}
								placeholder="postgres://user:password@localhost:5432/mydb"
								spellCheck={false}
								autoComplete="off"
								aria-label="Connection URL"
								aria-invalid={Boolean(urlError)}
								aria-describedby="connect-url-hint"
								className="h-full rounded-r-none pr-36 font-mono focus-visible:ring-inset"
							/>
							{engine && (
								<span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] uppercase text-muted-foreground">
									{DATABASE_ENGINES[engine].label}
								</span>
							)}
						</div>
						{isConnectingUrl ? (
							<Button
								type="button"
								onClick={cancelConnectUrl}
								className="h-full w-28 rounded-l-none bg-clip-border"
							>
								<Spinner
									size="size-3.5"
									color="bg-primary-foreground"
								/>
								Cancel
							</Button>
						) : (
							<Button
								type="submit"
								disabled={!url.trim()}
								className="h-full w-28 rounded-l-none bg-clip-border"
							>
								Connect
								<Kbd className="border-0 bg-primary-foreground/15 text-primary-foreground">
									↵
								</Kbd>
							</Button>
						)}
					</div>
				</form>
			</div>

			<div hidden={mode !== "fields"}>
				<ConnectFieldsForm
					onConnect={connect}
					onCancel={cancelConnectUrl}
					isConnecting={isConnectingUrl}
					onEdit={clearUrlError}
					initial={prefill}
				/>
			</div>

			<div className="flex items-start justify-between gap-4">
				<div className="min-w-0 space-y-2">
					<p
						id="connect-url-hint"
						role={urlError ? "alert" : undefined}
						className={cn("text-xs", urlError ? "text-destructive" : "text-muted-foreground")}
					>
						{urlError ?? "The connection is tested first. Nothing changes if it fails."}
					</p>
					{tlsRetryUrl && (
						<Button
							type="button"
							variant="outline"
							size="xs"
							disabled={isConnectingUrl}
							onClick={() => {
								if (mode === "url") setUrl(tlsRetryUrl);
								connect(tlsRetryUrl);
							}}
						>
							Retry with SSL
						</Button>
					)}
				</div>
				<label
					className={cn(
						"flex shrink-0 items-center gap-1.5 text-xs",
						noReadOnly ? "text-muted-foreground" : "cursor-pointer",
					)}
					title={
						noReadOnly
							? `${DATABASE_ENGINES[engine].label} connections cannot be opened read-only`
							: "Open in a session that refuses writes"
					}
				>
					<Checkbox
						checked={readOnly && !noReadOnly}
						onCheckedChange={(checked) => setReadOnly(checked === true)}
						disabled={Boolean(noReadOnly)}
					/>
					Read-only
					{noReadOnly && <span>(not supported)</span>}
				</label>
			</div>

			{mode === "url" && (
				<div className="flex flex-wrap items-center gap-1 pt-1">
					<span className="mr-1 text-xs text-muted-foreground">Formats</span>
					{FORM_ENGINES.map((e) => (
						<Button
							key={e.id}
							type="button"
							variant="outline"
							size="xs"
							title={e.example}
							onClick={() => {
								setUrl(e.example);
								clearUrlError();
								inputRef.current?.focus();
							}}
							className="text-muted-foreground hover:text-foreground"
						>
							{e.label}
						</Button>
					))}
				</div>
			)}
		</div>
	);
};
