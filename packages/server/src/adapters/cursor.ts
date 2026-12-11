import type { z } from "zod";
import { HTTPException } from "@/http-exception.js";

/** A page cursor: its fields as base64url JSON. */
export const encodeCursor = <T>(data: T): string =>
	Buffer.from(JSON.stringify(data)).toString("base64url");

/** The fields of a cursor `encodeCursor` made as `schema`; 400 for any other cursor. */
export const requireCursor = <T>(cursor: string, schema: z.ZodType<T>): T => {
	try {
		return schema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
	} catch {
		throw new HTTPException(400, { message: INVALID_CURSOR_MESSAGE });
	}
};

export const INVALID_CURSOR_MESSAGE = "Invalid or stale page cursor";
