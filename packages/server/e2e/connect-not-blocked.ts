/**
 * Opening a connection while another one hangs, in-process, against a TCP server that accepts
 * and never answers (a firewalled or blackholed database looks the same to the driver).
 *
 * Failure modes it covers:
 * - an open that hangs until its connect timeout holds up every other open, the sample included;
 * - the hanging open never answers, or answers something other than a 400;
 * - the clients of a test that failed stay open (their socket to the silent server stays up);
 * - two opens of one URL at once register two connections instead of one.
 *
 *   bunx tsx e2e/connect-not-blocked.ts   # from packages/server; takes about 10 s
 *
 * Nothing outside a temporary directory is touched. summary.json goes to
 * e2e/artifacts/connect-not-blocked/ and is identical across runs.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer as createTcpServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { appRequest, checks, dataOf, freePort, writeArtifact } from "./lib.js";

const dir = await mkdtemp(join(tmpdir(), "db-studio-connect-blocked-"));

process.env.DB_STUDIO_CONFIG_DIR = join(dir, "config");

process.env.DB_STUDIO_TELEMETRY = "0";

const { createServer } = await import("../src/app.js");

const { closeAllConnections, listOpenConnections } =
	await import("../src/open-connections.js");

const { app } = createServer();

// Accepts connections and never answers them. It reads them, so it sees a client hang up.
const sockets = new Set<Socket>();

const silent = createTcpServer((socket) => {
	sockets.add(socket);
	socket.resume();
	socket.on("close", () => sockets.delete(socket));
});

const silentPort = await freePort();

await new Promise<void>((resolve) => silent.listen(silentPort, "127.0.0.1", resolve));

const post = async (pathname: string, body?: unknown) => {
	const response = await appRequest(app, "POST", pathname, { body });

	return { status: response.status, body: await response.json() };
};

const { report, finish } = checks();
const order: string[] = [];

const hanging = post("/api/connections", {
	url: `postgres://u:p@127.0.0.1:${silentPort}/db`,
}).then((result) => {
	order.push("hanging");

	return result;
});

// Opened only once the hanging test is on the wire, so the sample has to get past it.
while (sockets.size === 0) await new Promise((resolve) => setTimeout(resolve, 10));

const sample = await post("/api/connections/sample");

order.push("sample");

const hung = await hanging;

report(
	"the sample opens while another open hangs",
	sample.status === 200 && order[0] === "sample"
		? undefined
		: `sample answered ${sample.status}, order ${order.join(" then ")}`,
);

report(
	"the hanging open answers 400",
	hung.status === 400 ? undefined : `answered ${hung.status}`,
);

await new Promise((resolve) => setTimeout(resolve, 200));

report(
	"the failed test's clients are closed",
	sockets.size === 0 ? undefined : `${sockets.size} socket(s) still open`,
);

// Two opens of one file at once: both tabs end up on one connection.
const file = join(dir, "twice.sqlite");

await writeFile(file, ""); // an empty file is an empty SQLite database

const before = listOpenConnections().length;

const [first, second] = await Promise.all([
	post("/api/connections", { url: `sqlite://${file}` }),
	post("/api/connections", { url: `sqlite://${file}` }),
]);

const stateSchema = z.object({ active: z.object({ connectionId: z.string() }).nullable() });

const idOf = (result: { status: number; body: unknown }) =>
	result.status === 200 ? dataOf(stateSchema, result.body).active?.connectionId : undefined;

const opened = listOpenConnections().length - before;

report(
	"two opens of one URL at once register one connection",
	first.status === 200 && second.status === 200 && idOf(first) === idOf(second) && opened === 1
		? undefined
		: `statuses ${first.status}/${second.status}, ${opened} registered`,
);

const summary = {
	sample: { status: sample.status, answeredFirst: order[0] === "sample" },
	hanging: { status: hung.status, socketsLeftOpen: sockets.size },
	sameUrlTwice: {
		statuses: [first.status, second.status],
		sameConnection: idOf(first) === idOf(second),
		registered: opened,
	},
};

const artifact = await writeArtifact("connect-not-blocked/summary.json", summary);

await closeAllConnections();

silent.close();

await rm(dir, { recursive: true, force: true });

finish(artifact);
