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
import { cn } from "@db-studio/ui/utils";
import { useState } from "react";
import { useConnect } from "../hooks/use-connections";

/**
 * Paste a URL, Enter connects. The URL is tested first; a failure shows under the field.
 * Read-only opens it in a session that refuses writes, for engines that have one.
 */
export const ConnectUrlForm = () => {
	const [url, setUrl] = useState("");
	const [readOnly, setReadOnly] = useState(false);
	const { connectUrl, isConnectingUrl, urlError, clearUrlError } = useConnect();

	const engine = dbTypeFromProtocol(
		pastedConnectionUrl(url).split("://")[0]?.toLowerCase() ?? "",
	);

	const noReadOnly = engine && !DATABASE_ENGINES[engine].readOnly;

	return (
		<form
			className="space-y-1.5"
			onSubmit={(e) => {
				e.preventDefault();

				if (url.trim()) connectUrl({ url: url.trim(), readOnly: readOnly && !noReadOnly });
			}}
		>
			<div className="flex h-8">
				<div className="relative h-full min-w-0 flex-1">
					<Input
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
				<Button
					type="submit"
					disabled={!url.trim() || isConnectingUrl}
					className="h-full w-28 rounded-l-none bg-clip-border"
				>
					{isConnectingUrl ? (
						<Spinner
							size="size-3.5"
							color="bg-primary-foreground"
						/>
					) : (
						<>
							Connect
							<Kbd className="border-0 bg-primary-foreground/15 text-primary-foreground">
								↵
							</Kbd>
						</>
					)}
				</Button>
			</div>
			<div className="flex items-start justify-between gap-4">
				<p
					id="connect-url-hint"
					role={urlError ? "alert" : undefined}
					className={cn("text-xs", urlError ? "text-destructive" : "text-muted-foreground")}
				>
					{urlError ?? "The connection is tested first. Nothing changes if it fails."}
				</p>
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
		</form>
	);
};
