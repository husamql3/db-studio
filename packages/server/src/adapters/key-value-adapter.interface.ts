import type {
	CreateKeySchemaType,
	DeleteKeyQuerySchemaType,
	DeleteKeyResultSchemaType,
	KeyActionSchemaType,
	KeyDetailsQuerySchemaType,
	KeyDetailsResultSchemaType,
	KeyRawQuerySchemaType,
	KeyRawResultSchemaType,
	KeyScanQuerySchemaType,
	KeyScanResultSchemaType,
	KeyWriteResultSchemaType,
} from "@db-studio/shared/types";
import type { DbParams } from "@/adapters/adapter.interface.js";

export interface IKeyValueAdapter {
	scanKeys(params: KeyScanQuerySchemaType): Promise<KeyScanResultSchemaType>;
	getKeyDetails(
		params: KeyDetailsQuerySchemaType & { key: string },
	): Promise<KeyDetailsResultSchemaType>;
	getStringChunk(
		params: KeyRawQuerySchemaType & { key: string },
	): Promise<KeyRawResultSchemaType>;
	createKey(params: CreateKeySchemaType & DbParams): Promise<KeyWriteResultSchemaType>;
	applyKeyAction(
		params: KeyActionSchemaType & DbParams & { key: string },
	): Promise<KeyWriteResultSchemaType>;
	deleteKey(
		params: DeleteKeyQuerySchemaType & { key: string },
	): Promise<DeleteKeyResultSchemaType>;
}
