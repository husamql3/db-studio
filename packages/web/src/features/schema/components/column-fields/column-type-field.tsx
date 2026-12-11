import { Button } from "@db-studio/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@db-studio/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@db-studio/ui/popover";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import {
	type Control,
	Controller,
	type FieldPathByValue,
	type FieldValues,
} from "react-hook-form";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { COLUMN_TYPE_GROUPS } from "./column-field";

export const ColumnTypeField = <T extends FieldValues>({
	control,
	name,
	onPick,
}: {
	control: Control<T>;
	name: FieldPathByValue<T, string>;
	onPick?: (type: string) => void;
}) => {
	const [typePickerOpen, setTypePickerOpen] = useState(false);
	const isDocument = useDatabaseEngine()?.dataModel === "document";
	const typeGroups = COLUMN_TYPE_GROUPS[isDocument ? "document" : "relational"];

	return (
		<Controller
			control={control}
			name={name}
			render={({ field, fieldState }) => (
				<Popover
					modal={true}
					open={typePickerOpen}
					onOpenChange={setTypePickerOpen}
				>
					<PopoverTrigger asChild>
						<Button
							id={name}
							role="combobox"
							aria-expanded={typePickerOpen}
							aria-controls={`${name}-listbox`}
							variant="outline"
							aria-invalid={fieldState.invalid || undefined}
							className="w-full justify-between border-input bg-background px-3 font-normal hover:bg-background"
						>
							{field.value || "Select type"}
							<ChevronDownIcon
								aria-hidden="true"
								className="-me-1 opacity-60"
								size={16}
							/>
						</Button>
					</PopoverTrigger>
					<PopoverContent
						id={`${name}-listbox`}
						align="start"
						className="w-full min-w-[--radix-popper-anchor-width] border-input p-0"
					>
						<Command>
							<CommandInput placeholder="Search type..." />
							<CommandList>
								<CommandEmpty>No type found.</CommandEmpty>
								{typeGroups.map(([category, types]) => (
									<CommandGroup
										key={category}
										heading={category}
									>
										{types.map((type) => (
											<CommandItem
												key={type.value}
												value={`${type.value} ${type.description}`}
												onSelect={() => {
													field.onChange(type.value);
													onPick?.(type.value);
													setTypePickerOpen(false);
												}}
											>
												<div className="flex flex-col gap-1 items-start flex-1">
													<p className="font-medium">{type.value}</p>
													<span className="text-xs text-muted-foreground">
														{type.description}
													</span>
												</div>
												{field.value === type.value && (
													<CheckIcon
														className="ml-auto shrink-0"
														size={16}
													/>
												)}
											</CommandItem>
										))}
									</CommandGroup>
								))}
							</CommandList>
						</Command>
					</PopoverContent>
				</Popover>
			)}
		/>
	);
};
