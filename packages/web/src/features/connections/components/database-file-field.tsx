import { Button } from "@db-studio/ui/button";
import { Input } from "@db-studio/ui/input";
import { cn } from "@db-studio/ui/utils";
import { FileUp } from "lucide-react";
import { useState } from "react";

/**
 * A SQLite or DuckDB file path: typed, dropped, or (in the desktop app) picked. A browser hides a
 * dropped file's folder, so there only its name is filled in, with a hint to complete the path.
 */
export const DatabaseFileField = ({
	id,
	value,
	onChange,
}: {
	id: string;
	value: string;
	onChange: (path: string) => void;
}) => {
	const [isOver, setIsOver] = useState(false);
	const [droppedName, setDroppedName] = useState<string | null>(null);
	const desktop = window.dbStudioDesktop;

	const choose = (path: string, nameOnly = false) => {
		onChange(path);
		setDroppedName(nameOnly ? path : null);
	};

	return (
		<div className="space-y-1.5">
			<div className="flex gap-1.5">
				<Input
					id={id}
					variant="outline"
					value={value}
					onChange={(e) => choose(e.target.value)}
					placeholder="/absolute/path/to/app.db"
					spellCheck={false}
					autoComplete="off"
					className="h-8 flex-1 font-mono"
				/>
				{desktop && (
					<Button
						type="button"
						variant="outline"
						className="h-8"
						onClick={async () => {
							const path = await desktop.pickDatabaseFile();

							if (path) choose(path);
						}}
					>
						Browse…
					</Button>
				)}
			</div>
			<section
				aria-label="Drop a database file"
				onDragOver={(e) => {
					e.preventDefault();
					setIsOver(true);
				}}
				onDragLeave={() => setIsOver(false)}
				onDrop={(e) => {
					e.preventDefault();
					setIsOver(false);
					const file = e.dataTransfer.files[0];

					if (!file) return;
					const path = desktop?.pathForFile(file);
					choose(path || file.name, !path);
				}}
				className={cn(
					"flex items-center justify-center gap-2 rounded-sm border border-dashed py-4 text-xs text-muted-foreground transition-colors",
					isOver && "border-primary bg-primary/5 text-foreground",
				)}
			>
				<FileUp className="size-3.5" />
				Drop a database file here
			</section>
			{droppedName && (
				<p className="text-xs text-muted-foreground">
					Browsers hide where a dropped file lives. Put the folder of{" "}
					<span className="font-mono text-foreground">{droppedName}</span> in front of its
					name.
				</p>
			)}
		</div>
	);
};
