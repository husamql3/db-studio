import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { CONSTANTS } from "@/utils/constants";

/** A sidebar list's schema dropdown, over the `schemas` from `useSchemaChoice`. */
export const SidebarSchemaSelect = ({
	schemas,
	value,
	onChange,
}: {
	schemas: string[];
	value: string;
	onChange: (schema: string) => void;
}) => (
	<div className="px-3 pt-3">
		<Select
			value={value}
			onValueChange={onChange}
		>
			<SelectTrigger
				variant="outline"
				aria-label="Schema"
				className="h-8! w-full justify-between rounded-sm"
			>
				<SelectValue placeholder="Select schema" />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={CONSTANTS.ALL_SCHEMAS}>All schemas</SelectItem>
				{schemas.map((schema) => (
					<SelectItem
						key={schema}
						value={schema}
					>
						{schema}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	</div>
);
