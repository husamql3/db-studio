import {
	FILTER_OPERATORS,
	type ColumnInfoSchemaType,
	type FilterOperator,
	type FilterType,
} from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Input } from "@db-studio/ui/input";
import { Kbd } from "@db-studio/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@db-studio/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { cn } from "@db-studio/ui/utils";
import { Filter, X } from "lucide-react";
import { useState } from "react";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import type { TableRef } from "@/utils/table-id";

/** The menu: `is null` and `is not null` replace `is` and `is not`, which saved filters may hold. */
const OPERATORS: FilterOperator[] = FILTER_OPERATORS.filter(
	(operator) => operator !== "is" && operator !== "is not",
);

/** Operators that take no value. */
const VALUELESS = new Set<FilterOperator>(["is null", "is not null"]);

const LIKE = new Set<FilterOperator>(["like", "not like", "ilike", "not ilike"]);

/**
 * Edits a copy of `filters` and hands the result to `onApply`, so callers keep the state.
 * Give `open` and `onOpenChange` to open it from elsewhere; `focusColumn` then starts a new row
 * on that column with its value input focused.
 */
export const FilterPopup = ({
	tableName,
	schemaName,
	filters,
	onApply,
	variant = "toolbar",
	open,
	onOpenChange,
	focusColumn,
	shortcut,
}: TableRef & {
	filters: FilterType[];
	onApply: (filters: FilterType[]) => void;
	/** "sheet" labels the trigger, for use inside a sheet. */
	variant?: "toolbar" | "sheet";
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	focusColumn?: string;
	/** The key that opens the popup, shown in the trigger's tooltip. */
	shortcut?: string;
}) => {
	const { tableCols } = useTableCols({ tableName, schemaName });

	const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
	const isOpen = open ?? uncontrolledOpen;
	const setIsOpen = onOpenChange ?? setUncontrolledOpen;

	const hasActiveFilters = filters.length > 0;

	const trigger = (
		<PopoverTrigger asChild>
			<Button
				type="button"
				variant="ghost"
				className={cn(
					"border-l-0 border-y-0 border-r border-border rounded-none text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors data-[active=true]:text-primary data-[active=true]:bg-primary/10",
					variant === "sheet" && "text-xs h-full",
					variant === "toolbar" && (hasActiveFilters ? "h-8! px-2" : "size-8! aspect-square"),
				)}
				aria-label={
					hasActiveFilters
						? `Filter table data (${filters.length} active)`
						: "Filter table data"
				}
				data-active={hasActiveFilters}
			>
				<Filter className="size-4" />
				{variant === "sheet" && "Filter"}
				{hasActiveFilters && (
					<Kbd className="text-[10px] font-normal text-primary-foreground bg-primary px-1.5 py-0.5">
						{filters.length}
					</Kbd>
				)}
			</Button>
		</PopoverTrigger>
	);

	return (
		<Popover
			open={isOpen}
			onOpenChange={setIsOpen}
		>
			{shortcut ? (
				<Tooltip>
					<TooltipTrigger asChild>{trigger}</TooltipTrigger>
					<TooltipContent side="bottom">
						Filter <Kbd>{shortcut}</Kbd>
					</TooltipContent>
				</Tooltip>
			) : (
				trigger
			)}

			<PopoverContent
				className="w-md"
				align="start"
			>
				<FilterForm
					tableCols={tableCols}
					filters={filters}
					focusColumn={focusColumn}
					onApply={(next) => {
						onApply(next);
						setIsOpen(false);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
};

/** Mounts with each opening of the popup, so its rows start from the applied filters. */
const FilterForm = ({
	tableCols,
	filters,
	focusColumn,
	onApply,
}: {
	tableCols: ColumnInfoSchemaType[] | undefined;
	filters: FilterType[];
	focusColumn: string | undefined;
	onApply: (filters: FilterType[]) => void;
}) => {
	// MongoDB matches `like` values as literal text, so SQL's `%` wildcards would never match.
	const engine = useDatabaseEngine();

	const newFilter = (columnName = tableCols?.[0]?.columnName ?? ""): FilterType => ({
		columnName,
		operator: "=",
		value: "",
	});

	const [localFilters, setLocalFilters] = useState<FilterType[]>(() => {
		if (focusColumn) return [...filters, newFilter(focusColumn)];

		// With nothing applied yet, open on an empty row so the user can type right away.
		return filters.length > 0 || !tableCols?.[0] ? filters : [newFilter()];
	});

	const handleAddFilter = () => {
		setLocalFilters((prev) => [...prev, newFilter()]);
	};

	const handleRemoveFilter = (index: number) => {
		setLocalFilters(localFilters.filter((_, i) => i !== index));
	};

	const handleFilterColumnChange = (index: number, columnName: string) => {
		setLocalFilters(
			localFilters.map((filter, i) => (i === index ? { ...filter, columnName } : filter)),
		);
	};

	const handleFilterValueChange = (index: number, value: string) => {
		setLocalFilters(
			localFilters.map((filter, i) => (i === index ? { ...filter, value } : filter)),
		);
	};

	const handleFilterOperatorChange = (index: number, value: string) => {
		const operator = FILTER_OPERATORS.find((op) => op === value);

		if (!operator) return;
		setLocalFilters(
			localFilters.map((filter, i) =>
				i === index
					? { ...filter, operator, value: VALUELESS.has(operator) ? "" : filter.value }
					: filter,
			),
		);
	};

	const applyFilters = () => {
		onApply(
			localFilters.filter(
				(f) => f.columnName && (f.value !== "" || VALUELESS.has(f.operator)),
			),
		);
	};

	return (
		<form
			className="space-y-2"
			onSubmit={(event) => {
				event.preventDefault();
				applyFilters();
			}}
		>
			<div className="flex items-center gap-4">
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="text-sm"
					onClick={handleAddFilter}
				>
					Add filter
					{localFilters && localFilters.length > 0 && (
						<Kbd className="text-xs font-normal text-primary bg-primary/10 border border-primary/30 px-1.5 py-0.5">
							{localFilters.length}
						</Kbd>
					)}
				</Button>
			</div>

			<div className="flex flex-col gap-4">
				{localFilters.length > 0 ? (
					localFilters.map((filter, index) => (
						<div
							key={index}
							className="flex-1 flex h-9 gap-2"
						>
							<Select
								value={filter.columnName}
								onValueChange={(value) => handleFilterColumnChange(index, value)}
							>
								<SelectTrigger
									className="w-full flex-1"
									aria-label="Filter column"
								>
									<SelectValue placeholder="Select column" />
								</SelectTrigger>
								<SelectContent>
									{tableCols?.map((col) => (
										<SelectItem
											key={col.columnName}
											value={col.columnName}
										>
											{col.columnName}
										</SelectItem>
									))}
								</SelectContent>
							</Select>

							<Select
								value={filter.operator}
								onValueChange={(value) => handleFilterOperatorChange(index, value)}
							>
								<SelectTrigger aria-label="Filter operator">
									<SelectValue placeholder="Op" />
								</SelectTrigger>
								<SelectContent>
									{/* A saved or shared filter may use an operator the menu no longer lists, such as `is`. */}
									{(OPERATORS.includes(filter.operator)
										? OPERATORS
										: [...OPERATORS, filter.operator]
									).map((operator) => (
										<SelectItem
											key={operator}
											value={operator}
										>
											{operator}
										</SelectItem>
									))}
								</SelectContent>
							</Select>

							{!VALUELESS.has(filter.operator) && (
								<Input
									// Opened for a column, the popup waits for that row's value.
									autoFocus={!!focusColumn && index === localFilters.length - 1}
									type="text"
									placeholder={
										!LIKE.has(filter.operator)
											? "Value"
											: engine?.dataModel === "document"
												? "Text to match"
												: "%pattern%"
									}
									aria-label="Filter value"
									value={filter.value}
									onChange={(e) => handleFilterValueChange(index, e.target.value)}
								/>
							)}

							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="text-xs"
								aria-label="Remove filter"
								onClick={() => handleRemoveFilter(index)}
							>
								<X className="size-4" />
							</Button>
						</div>
					))
				) : (
					<div className="flex-1 flex h-9 gap-2 items-center justify-center">
						<p className="text-sm text-muted-foreground text-center">No filters applied</p>
					</div>
				)}
			</div>

			<div className="gap-2 flex justify-end">
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="text-sm"
					onClick={() => onApply([])}
				>
					Reset
				</Button>
				<Button
					type="submit"
					variant="default"
					size="lg"
					className="text-sm"
				>
					Apply
				</Button>
			</div>
		</form>
	);
};
