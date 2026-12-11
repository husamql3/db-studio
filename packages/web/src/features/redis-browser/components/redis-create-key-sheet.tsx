import {
	type EncodedRedisValueSchemaType,
	REDIS_KEY_TYPES,
	type RedisKeyType,
} from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@db-studio/ui/field";
import { Input } from "@db-studio/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { useState } from "react";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useOverlayStore } from "@/stores/overlay.store";
import { useRedisKeyMutations } from "../hooks/use-redis-browser";
import { ttlMsFromSeconds } from "../lib/redis-format";
import { REDIS_KEY_TYPE_INFO } from "../lib/redis-key-types";
import { encodeTextValue, RedisValueInput } from "./redis-value";

const emptyValue = encodeTextValue("");

export const RedisCreateKeySheet = () => {
	const { closeOverlay, isOverlayOpen } = useOverlayStore();
	const [key, setKey] = useState<EncodedRedisValueSchemaType | null>(emptyValue);
	const [type, setType] = useState<RedisKeyType>("string");
	const [first, setFirst] = useState<EncodedRedisValueSchemaType | null>(emptyValue);
	const [second, setSecond] = useState<EncodedRedisValueSchemaType | null>(emptyValue);
	const [score, setScore] = useState("0");
	const [ttl, setTtl] = useState("");
	const { createKey, isPending } = useRedisKeyMutations();
	const open = isOverlayOpen("redis-browser.create-key");

	const info = REDIS_KEY_TYPE_INFO[type];
	const needsSecond = info.second === "value";
	const invalid = key === null || first === null || (needsSecond && second === null);

	const submit = async () => {
		// A stale null `second` from a previously-selected type must not block
		// types that never render the second input.
		const pairValue = needsSecond ? second : emptyValue;

		if (key === null || first === null || pairValue === null) return;
		const value = info.initialValue({ first, second: pairValue, score: Number(score) });

		try {
			await createKey({ key, type: value.kind, value, ttlMs: ttlMsFromSeconds(ttl) });
		} catch {
			// toast.promise in the mutation hook already surfaced the failure.
			return;
		}

		setKey(emptyValue);
		setType("string");
		setFirst(emptyValue);
		setSecond(emptyValue);
		setScore("0");
		setTtl("");
		closeOverlay("redis-browser.create-key");
	};

	return (
		<SheetSidebar
			title="Create Redis key"
			description="Creates the key atomically and never overwrites an existing key."
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) closeOverlay("redis-browser.create-key");
			}}
			size="sm:max-w-md!"
			headerClassName="border-b border-border p-4"
			titleClassName="text-sm font-medium"
			contentClassName="space-y-4 px-4 py-4"
		>
			<FieldGroup className="gap-4">
				<Field>
					<FieldLabel htmlFor="redis-key-name">Key</FieldLabel>
					<RedisValueInput
						id="redis-key-name"
						value={key}
						onChange={setKey}
						className="h-8"
						placeholder="cache:user:42"
					/>
					<FieldDescription>
						Text, hexadecimal, and Base64 keys are supported.
					</FieldDescription>
				</Field>

				<Field>
					<FieldLabel htmlFor="redis-key-type">Type</FieldLabel>
					<Select
						value={type}
						// SAFETY: the select offers only REDIS_KEY_TYPES.
						onValueChange={(value) => setType(value as RedisKeyType)}
					>
						<SelectTrigger
							id="redis-key-type"
							className="h-8!"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{REDIS_KEY_TYPES.map((item) => (
								<SelectItem
									key={item}
									value={item}
								>
									{item}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</Field>

				<Field>
					<FieldLabel htmlFor="redis-key-first-value">{info.firstLabel}</FieldLabel>
					<RedisValueInput
						id="redis-key-first-value"
						value={first}
						onChange={setFirst}
					/>
				</Field>

				{needsSecond && (
					<Field>
						<FieldLabel htmlFor="redis-key-second-value">Initial value</FieldLabel>
						<RedisValueInput
							id="redis-key-second-value"
							value={second}
							onChange={setSecond}
						/>
					</Field>
				)}

				{info.second === "score" && (
					<Field>
						<FieldLabel htmlFor="redis-key-score">Score</FieldLabel>
						<Input
							id="redis-key-score"
							type="number"
							value={score}
							onChange={(event) => setScore(event.target.value)}
							className="font-mono"
						/>
					</Field>
				)}

				<Field>
					<FieldLabel htmlFor="redis-key-ttl">TTL in seconds</FieldLabel>
					<Input
						id="redis-key-ttl"
						type="number"
						min={1}
						value={ttl}
						onChange={(event) => setTtl(event.target.value)}
						placeholder="Persistent"
						className="font-mono h-8"
					/>
					<FieldDescription>Leave empty to create a persistent key.</FieldDescription>
				</Field>
			</FieldGroup>

			<div className="flex justify-end gap-2 border-t border-border pt-4">
				<Button
					variant="outline"
					onClick={() => closeOverlay("redis-browser.create-key")}
				>
					Cancel
				</Button>
				<Button
					disabled={isPending || invalid}
					onClick={submit}
				>
					Create key
				</Button>
			</div>
		</SheetSidebar>
	);
};
