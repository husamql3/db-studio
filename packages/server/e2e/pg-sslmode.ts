/**
 * Opening a PostgreSQL URL with each `sslmode`, against a server whose certificate no public CA
 * signed (self-signed, or a private CA such as RDS, Heroku, DigitalOcean and Render use).
 *
 * Failure modes it covers:
 * - an sslmode that asks for TLS opens a plaintext session (checked in `pg_stat_ssl`);
 * - `sslmode=require` (what the Fields SSL switch writes) verifies the certificate, so the
 *   connection fails with "self-signed certificate in certificate chain";
 * - `PGSSLMODE=require` with no `sslmode` in the URL verifies it the same way;
 * - `prefer` or pg's own `no-verify` refuses the certificate;
 * - `verify-full`, or `verify-ca` without `sslrootcert`, accepts a certificate it cannot verify;
 * - `verify-ca` with `sslrootcert` naming the signing CA is refused for its host name, which
 *   verify-ca does not check;
 * - pg-connection-string prints its "SECURITY WARNING" about SSL modes on stderr.
 *
 * Start a disposable server with TLS on (`-c ssl=on` and a certificate signed by your own CA), then
 *
 *   DATABASE_URL=postgres://user:pass@127.0.0.1:5432/db PG_SSL_ROOT_CERT=/path/ca.crt \
 *     bunx tsx e2e/pg-sslmode.ts
 *
 * DATABASE_URL has no sslmode; the server must also accept plaintext (the default pg_hba.conf
 * does). PG_SSL_ROOT_CERT is optional: without it the verify-ca-with-CA case is skipped. Writes
 * e2e/artifacts/pg-sslmode.json; saved connections go to a temporary directory.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { checks, databaseName, requireDatabaseUrl, writeArtifact } from "./lib.js";

const { url } = requireDatabaseUrl("pg");
const rootCert = process.env.PG_SSL_ROOT_CERT;
const configDir = await mkdtemp(join(tmpdir(), "db-studio-pg-sslmode-"));

process.env.DB_STUDIO_CONFIG_DIR = configDir;

delete process.env.PGSSLMODE;

const sslWarnings: string[] = [];

process.on("warning", (warning) => {
	if (/SSL mode/i.test(warning.message)) sslWarnings.push(warning.message.split("\n")[0]);
});

const { createServer } = await import("../src/app.js");
const { closeAllConnections } = await import("../src/open-connections.js");
const { app } = createServer();

const appRequest = (
	method: string,
	pathname: string,
	{ body, connectionId }: { body?: unknown; connectionId?: string } = {},
) => {
	const headers: Record<string, string> = {};

	if (body !== undefined) headers["Content-Type"] = "application/json";

	if (connectionId) headers["X-Connection-Id"] = connectionId;

	return app.handle(
		new Request(new URL(pathname, "http://localhost"), {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body),
		}),
	);
};

const withParams = (params: Record<string, string>) => {
	const target = new URL(url);

	for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);

	return target.toString();
};

type Outcome = "encrypted" | "plaintext" | "refused";

type Case = { name: string; params: Record<string, string>; env?: string; expect: Outcome };

const cases: Case[] = [
	{ name: "sslmode=require", params: { sslmode: "require" }, expect: "encrypted" },
	{ name: "sslmode=prefer", params: { sslmode: "prefer" }, expect: "encrypted" },
	{ name: "sslmode=no-verify", params: { sslmode: "no-verify" }, expect: "encrypted" },
	{ name: "sslmode=disable", params: { sslmode: "disable" }, expect: "plaintext" },
	{ name: "PGSSLMODE=require, no sslmode", params: {}, env: "require", expect: "encrypted" },
	{ name: "sslmode=verify-full", params: { sslmode: "verify-full" }, expect: "refused" },
	{
		name: "sslmode=verify-ca without sslrootcert",
		params: { sslmode: "verify-ca" },
		expect: "refused",
	},
	...(rootCert
		? ([
				{
					name: "sslmode=verify-ca with the signing CA",
					params: { sslmode: "verify-ca", sslrootcert: rootCert },
					expect: "encrypted",
				},
				{
					name: "sslmode=verify-full with the signing CA, wrong host name",
					params: { sslmode: "verify-full", sslrootcert: rootCert },
					expect: "refused",
				},
			] satisfies Case[])
		: []),
];

const openedSchema = z.object({
	data: z.object({ active: z.object({ connectionId: z.string() }) }),
});

const apiErrorSchema = z.object({ error: z.string() });

const sslRowsSchema = z.object({
	data: z.object({ rows: z.tuple([z.object({ ssl: z.boolean() })]) }),
});

/** Whether the session the connection opened runs over TLS, from the server's own view. */
const sessionEncrypted = async (connectionId: string) => {
	const response = await appRequest("POST", `/api/pg/query?db=${databaseName(url)}`, {
		connectionId,
		body: { query: "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()" },
	});

	return sslRowsSchema.parse(await response.json()).data.rows[0].ssl;
};

const tally = checks();
const results: { name: string; status: number; outcome: Outcome; error?: string }[] = [];

try {
	for (const { name, params, env, expect } of cases) {
		if (env) process.env.PGSSLMODE = env;

		try {
			const response = await appRequest("POST", "/api/connections", {
				body: { url: withParams(params) },
			});

			const body = await response.json();

			const result = response.ok
				? {
						name,
						status: response.status,
						outcome: (await sessionEncrypted(
							openedSchema.parse(body).data.active.connectionId,
						))
							? ("encrypted" as const)
							: ("plaintext" as const),
					}
				: {
						name,
						status: response.status,
						outcome: "refused" as const,
						error: apiErrorSchema.parse(body).error,
					};

			results.push(result);
			tally.report(
				`${name}: ${expect}`,
				result.outcome === expect ? undefined : JSON.stringify(result),
			);
		} finally {
			delete process.env.PGSSLMODE;
			await closeAllConnections();
		}
	}

	tally.report(
		"no SSL mode warning on stderr",
		sslWarnings.length ? sslWarnings.join("; ") : undefined,
	);
} finally {
	await rm(configDir, { recursive: true, force: true });
}

tally.finish(await writeArtifact("pg-sslmode.json", { cases: results, sslWarnings }));
