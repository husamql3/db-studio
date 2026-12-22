import { Button } from "@db-studio/ui/button";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { Spinner } from "@db-studio/ui/spinner";
import { Switch } from "@db-studio/ui/switch";
import { cn } from "@db-studio/ui/utils";
import { Eye, EyeOff } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import {
	buildConnectionUrl,
	type ConnectionFields,
	canConnect,
	EMPTY_FIELDS,
	FORM_ENGINES,
} from "../utils/connection-url";
import { DatabaseFileField } from "./database-file-field";

const Field = ({
	label,
	htmlFor,
	className,
	children,
}: {
	label: string;
	htmlFor: string;
	className?: string;
	children: ReactNode;
}) => (
	<div className={cn("space-y-1.5", className)}>
		<Label
			htmlFor={htmlFor}
			className="text-muted-foreground"
		>
			{label}
		</Label>
		{children}
	</div>
);

const SecretInput = ({
	id,
	value,
	onChange,
	placeholder,
	autoFocus,
}: {
	id: string;
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	autoFocus?: boolean;
}) => {
	const [visible, setVisible] = useState(false);

	return (
		<div className="relative">
			<Input
				id={id}
				autoFocus={autoFocus}
				type={visible ? "text" : "password"}
				variant="outline"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder}
				autoComplete="off"
				spellCheck={false}
				className="h-8 pr-8 font-mono"
			/>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				onClick={() => setVisible(!visible)}
				aria-label={visible ? "Hide" : "Show"}
				aria-controls={id}
				aria-pressed={visible}
				className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
			>
				{visible ? <EyeOff /> : <Eye />}
			</Button>
		</div>
	);
};

/**
 * Host, port, credentials and the rest as separate fields, built into a connection URL (each part
 * percent-encoded) and connected through the same flow as a pasted URL.
 */
export const ConnectFieldsForm = ({
	scheme,
	onSchemeChange,
	onConnect,
	onCancel,
	isConnecting,
	onEdit,
	initial,
}: {
	scheme: string;
	onSchemeChange: (scheme: string) => void;
	onConnect: (url: string) => void;
	/** Stops waiting for the test in flight. */
	onCancel: () => void;
	isConnecting: boolean;
	/** Called on every change, to clear a previous failure. */
	onEdit: () => void;
	/** Filled in from a server found on this machine; the password field takes focus. */
	initial?: Partial<ConnectionFields>;
}) => {
	const id = useId();
	const [fields, setFields] = useState<ConnectionFields>({ ...EMPTY_FIELDS, ...initial });
	const engine = FORM_ENGINES.find((e) => e.scheme === scheme) ?? FORM_ENGINES[0];
	const exampleHost = /^[^:]+:\/\/([^/?]*)/.exec(engine.example)?.[1];

	const set = (patch: Partial<ConnectionFields>) => {
		setFields({ ...fields, ...patch });
		onEdit();
	};

	const text = (key: "host" | "port" | "user" | "database", placeholder?: string) => (
		<Input
			id={`${id}-${key}`}
			variant="outline"
			value={fields[key]}
			onChange={(e) => set({ [key]: e.target.value })}
			placeholder={placeholder}
			spellCheck={false}
			autoComplete="off"
			className="h-8 font-mono"
		/>
	);

	return (
		<form
			className="grid grid-cols-6 gap-x-2 gap-y-3"
			onSubmit={(e) => {
				e.preventDefault();

				if (canConnect(engine, fields) && !isConnecting)
					onConnect(buildConnectionUrl(engine, fields));
			}}
		>
			<Field
				label="Engine"
				htmlFor={`${id}-engine`}
				className="col-span-2"
			>
				<Select
					value={engine.scheme}
					onValueChange={(value) => {
						onSchemeChange(value);
						onEdit();
					}}
				>
					<SelectTrigger
						id={`${id}-engine`}
						variant="outline"
						className="w-full data-[size=default]:h-8"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{FORM_ENGINES.map((e) => (
							<SelectItem
								key={e.scheme}
								value={e.scheme}
							>
								{e.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>

			{engine.kind === "server" && (
				<>
					<Field
						label="Host"
						htmlFor={`${id}-host`}
						className="col-span-3"
					>
						{text("host", "localhost")}
					</Field>
					<Field
						label="Port"
						htmlFor={`${id}-port`}
					>
						{text("port", String(engine.defaultPort))}
					</Field>
					<Field
						label="Username"
						htmlFor={`${id}-user`}
						className="col-span-3"
					>
						{text("user")}
					</Field>
					<Field
						label="Password"
						htmlFor={`${id}-password`}
						className="col-span-3"
					>
						<SecretInput
							id={`${id}-password`}
							value={fields.password}
							onChange={(password) => set({ password })}
							autoFocus={Boolean(initial)}
						/>
					</Field>
					<Field
						label={engine.databaseLabel ?? "Database"}
						htmlFor={`${id}-database`}
						className={engine.tls ? "col-span-4" : "col-span-6"}
					>
						{text("database")}
					</Field>
					{engine.tls && (
						<div className="col-span-2 flex items-end">
							<Label className="flex h-8 items-center gap-2">
								<Switch
									checked={fields.tls}
									onCheckedChange={(tls) => set({ tls })}
								/>
								SSL/TLS
							</Label>
						</div>
					)}
				</>
			)}

			{engine.kind === "file" && (
				<Field
					label="File path"
					htmlFor={`${id}-file`}
					className="col-span-4"
				>
					<DatabaseFileField
						id={`${id}-file`}
						value={fields.file}
						onChange={(file) => set({ file })}
					/>
				</Field>
			)}

			{engine.kind === "hosted" && (
				<>
					<Field
						label="Database host"
						htmlFor={`${id}-host`}
						className="col-span-4"
					>
						{text("host", exampleHost)}
					</Field>
					<Field
						label="Auth token"
						htmlFor={`${id}-token`}
						className="col-span-6"
					>
						<SecretInput
							id={`${id}-token`}
							value={fields.token}
							onChange={(token) => set({ token })}
						/>
					</Field>
				</>
			)}

			{engine.kind === "service" && (
				<>
					<Field
						label="Account ID"
						htmlFor={`${id}-host`}
						className="col-span-4"
					>
						{text("host")}
					</Field>
					<Field
						label="Database ID"
						htmlFor={`${id}-database`}
						className="col-span-3"
					>
						{text("database")}
					</Field>
					<Field
						label="API token"
						htmlFor={`${id}-token`}
						className="col-span-3"
					>
						<SecretInput
							id={`${id}-token`}
							value={fields.token}
							onChange={(token) => set({ token })}
							placeholder="or CLOUDFLARE_API_TOKEN"
						/>
					</Field>
				</>
			)}

			<div className="col-span-6 flex justify-end">
				{isConnecting ? (
					<Button
						type="button"
						onClick={onCancel}
						className="h-8 w-28"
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
						disabled={!canConnect(engine, fields)}
						className="h-8 w-28"
					>
						Connect
					</Button>
				)}
			</div>
		</form>
	);
};
