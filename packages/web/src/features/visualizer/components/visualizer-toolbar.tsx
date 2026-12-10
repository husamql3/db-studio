import { Kbd } from "@db-studio/ui/kbd";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { cn } from "@db-studio/ui/utils";
import { Search } from "lucide-react";
import { useQueryState } from "nuqs";
import { type KeyboardEvent, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { VisualizerLegend } from "@/features/visualizer/components/visualizer-legend";
import type { GraphTable } from "@/features/visualizer/lib/schema-graph";
import { CONSTANTS } from "@/utils/constants";

const TableSearch = ({
	tables,
	onPick,
}: {
	tables: GraphTable[];
	onPick: (id: string) => void;
}) => {
	const inputRef = useRef<HTMLInputElement>(null);
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);
	const [highlighted, setHighlighted] = useState(0);

	useHotkeys("/", () => inputRef.current?.focus(), { useKey: true, preventDefault: true });

	const term = query.trim().toLowerCase();
	const matches = tables.filter((table) => table.id.toLowerCase().includes(term));
	const active = Math.min(highlighted, matches.length - 1);

	const close = () => {
		setOpen(false);
		setQuery("");
		setHighlighted(0);
	};

	const pick = (table: GraphTable) => {
		close();
		inputRef.current?.blur();
		onPick(table.id);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			setOpen(true);

			if (matches.length === 0) return;
			const step = event.key === "ArrowDown" ? 1 : -1;
			setHighlighted((active + step + matches.length) % matches.length);
		} else if (event.key === "Enter" && matches[active]) {
			event.preventDefault();
			pick(matches[active]);
		} else if (event.key === "Escape") {
			close();
			inputRef.current?.blur();
		}
	};

	return (
		<div className="relative h-8 w-72 border-r border-border">
			<label className="flex h-full items-center gap-2 px-2.5 text-muted-foreground focus-within:text-foreground">
				<Search className="size-4 shrink-0" />
				<input
					ref={inputRef}
					role="combobox"
					aria-label="Search tables"
					aria-expanded={open}
					aria-controls="visualizer-table-search"
					aria-activedescendant={
						open && matches[active] ? `visualizer-match-${active}` : undefined
					}
					value={query}
					placeholder="Search tables"
					onChange={(event) => {
						setQuery(event.target.value);
						setHighlighted(0);
						setOpen(true);
					}}
					onFocus={() => setOpen(true)}
					onBlur={close}
					onKeyDown={onKeyDown}
					className="h-full min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
				/>
				<Kbd className="text-xs">/</Kbd>
			</label>
			{open && (
				<div
					id="visualizer-table-search"
					role="listbox"
					aria-label="Tables"
					className="absolute top-full left-0 z-20 -mt-px max-h-72 w-full overflow-y-auto border border-border bg-popover py-1 text-xs shadow-md"
				>
					{matches.length === 0 ? (
						<div className="px-3 py-1.5 text-muted-foreground">No tables match</div>
					) : (
						matches.map((table, i) => (
							<div
								key={table.id}
								id={`visualizer-match-${i}`}
								role="option"
								tabIndex={-1}
								aria-selected={i === active}
								// Keeps the input focused, so its blur does not close the list first.
								onMouseDown={(event) => event.preventDefault()}
								onMouseEnter={() => setHighlighted(i)}
								onClick={() => pick(table)}
								className={cn(
									"cursor-pointer truncate px-3 py-1.5",
									i === active && "bg-muted text-foreground",
								)}
							>
								{table.schemaName && (
									<span className="text-muted-foreground/60">{table.schemaName}.</span>
								)}
								{table.tableName}
							</div>
						))
					)}
				</div>
			)}
		</div>
	);
};

const SchemaSelect = ({ schemas }: { schemas: string[] }) => {
	const [schema, setSchema] = useQueryState(CONSTANTS.ACTIVE_SCHEMA, {
		defaultValue: CONSTANTS.ALL_SCHEMAS,
	});

	return (
		<Select
			value={schema}
			onValueChange={(value) => void setSchema(value)}
		>
			<SelectTrigger
				aria-label="Schema"
				variant="outline"
				className="h-8! w-44 rounded-none border-0 border-r border-border"
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={CONSTANTS.ALL_SCHEMAS}>All schemas</SelectItem>
				{schemas.map((name) => (
					<SelectItem
						key={name}
						value={name}
					>
						{name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
};

/** The visualizer's top bar: table search, the schema filter (only with several schemas), legend. */
export const VisualizerToolbar = ({
	tables,
	schemas,
	onPick,
}: {
	tables: GraphTable[];
	schemas: string[];
	onPick: (id: string) => void;
}) => (
	<header className="flex h-8 w-full shrink-0 items-center justify-between border-b border-border bg-background">
		<div className="flex items-center">
			<TableSearch
				tables={tables}
				onPick={onPick}
			/>
			{schemas.length > 1 && <SchemaSelect schemas={schemas} />}
		</div>
		<VisualizerLegend />
	</header>
);
