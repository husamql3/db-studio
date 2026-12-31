import { mkdir, stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { quoteSqliteIdent } from "@/adapters/sqlite/sqlite.query-builder.js";
import { stateDir } from "@/config.js";
import { connect, queued } from "@/connection.js";
import { isSampleDatabaseUrl, sampleDatabaseFile } from "@/connections-store.js";
import { loadDriver } from "@/drivers.js";
import { closeConnection, listOpenConnections } from "@/open-connections.js";

/** The name the sample is saved under; the user can rename or remove it like any connection. */
export const SAMPLE_DATABASE_NAME = "Sample Database";

/** A small shop: customers place orders of products, each line an order item. */
const SEED = [
	`CREATE TABLE customers (
		id INTEGER PRIMARY KEY,
		name TEXT NOT NULL,
		email TEXT NOT NULL UNIQUE,
		country TEXT NOT NULL,
		is_vip BOOLEAN NOT NULL DEFAULT 0,
		preferences JSON,
		signed_up_at DATETIME NOT NULL
	)`,
	`CREATE TABLE products (
		id INTEGER PRIMARY KEY,
		sku TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		category TEXT NOT NULL,
		price REAL NOT NULL CHECK (price >= 0),
		stock INTEGER NOT NULL DEFAULT 0,
		is_active BOOLEAN NOT NULL DEFAULT 1,
		tags JSON
	)`,
	`CREATE TABLE orders (
		id INTEGER PRIMARY KEY,
		customer_id INTEGER NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
		status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'shipped', 'delivered', 'cancelled')),
		shipping_address TEXT NOT NULL,
		notes TEXT,
		ordered_at DATETIME NOT NULL
	)`,
	`CREATE TABLE order_items (
		id INTEGER PRIMARY KEY,
		order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
		product_id INTEGER NOT NULL REFERENCES products (id),
		quantity INTEGER NOT NULL CHECK (quantity > 0),
		unit_price REAL NOT NULL
	)`,
	"CREATE INDEX orders_customer_id_idx ON orders (customer_id)",
	"CREATE INDEX orders_status_idx ON orders (status)",
	"CREATE INDEX order_items_order_id_idx ON order_items (order_id)",
	"CREATE INDEX order_items_product_id_idx ON order_items (product_id)",
	`INSERT INTO customers (id, name, email, country, is_vip, preferences, signed_up_at) VALUES
		(1, 'Amara Okafor', 'amara@example.com', 'Nigeria', 1, '{"newsletter":true,"currency":"NGN"}', '2026-01-04T09:12:00Z'),
		(2, 'Lukas Weber', 'lukas@example.com', 'Germany', 0, '{"newsletter":false,"currency":"EUR"}', '2026-01-19T15:40:00Z'),
		(3, 'Sofia Rossi', 'sofia@example.com', 'Italy', 1, '{"newsletter":true,"currency":"EUR"}', '2026-02-02T11:05:00Z'),
		(4, 'Kenji Tanaka', 'kenji@example.com', 'Japan', 0, NULL, '2026-02-27T03:30:00Z'),
		(5, 'Elif Demir', 'elif@example.com', 'Türkiye', 0, '{"newsletter":true,"currency":"TRY"}', '2026-03-14T18:22:00Z'),
		(6, 'Mateo García', 'mateo@example.com', 'Spain', 0, '{"newsletter":false,"currency":"EUR"}', '2026-04-08T08:47:00Z'),
		(7, 'Priya Sharma', 'priya@example.com', 'India', 1, '{"newsletter":true,"currency":"INR"}', '2026-05-21T13:16:00Z'),
		(8, 'Noah Johnson', 'noah@example.com', 'United States', 0, NULL, '2026-06-30T20:01:00Z')`,
	`INSERT INTO products (id, sku, name, category, price, stock, is_active, tags) VALUES
		(1, 'KB-001', 'Mechanical Keyboard', 'Peripherals', 129.0, 42, 1, '["wired","rgb"]'),
		(2, 'MS-002', 'Wireless Mouse', 'Peripherals', 49.5, 120, 1, '["wireless"]'),
		(3, 'MN-003', '27" 4K Monitor', 'Displays', 399.99, 15, 1, '["4k","ips"]'),
		(4, 'HD-004', 'Noise-Cancelling Headphones', 'Audio', 249.0, 30, 1, '["wireless","anc"]'),
		(5, 'WC-005', 'HD Webcam', 'Video', 79.9, 0, 1, '["1080p"]'),
		(6, 'DK-006', 'USB-C Dock', 'Accessories', 189.0, 25, 1, '["usb-c","hdmi"]'),
		(7, 'LS-007', 'Laptop Stand', 'Accessories', 39.0, 64, 1, '["aluminium"]'),
		(8, 'MP-008', 'Desk Mat', 'Accessories', 24.0, 200, 1, '["xl"]'),
		(9, 'SP-009', 'Desktop Speakers', 'Audio', 149.0, 8, 1, '["bluetooth"]'),
		(10, 'TB-010', 'Drawing Tablet', 'Peripherals', 219.0, 0, 0, '["discontinued"]')`,
	`INSERT INTO orders (id, customer_id, status, shipping_address, notes, ordered_at) VALUES
		(1, 1, 'delivered', '12 Admiralty Way, Lagos', NULL, '2026-07-02T10:15:00Z'),
		(2, 2, 'delivered', 'Torstraße 88, Berlin', 'Leave at the door', '2026-07-09T16:42:00Z'),
		(3, 3, 'shipped', 'Via Roma 21, Milan', NULL, '2026-08-11T09:03:00Z'),
		(4, 1, 'paid', '12 Admiralty Way, Lagos', 'Gift wrap, please', '2026-08-19T12:30:00Z'),
		(5, 4, 'cancelled', '3-1 Shibuya, Tokyo', 'Ordered twice by mistake', '2026-08-23T01:57:00Z'),
		(6, 5, 'delivered', 'Bağdat Cd. 155, Istanbul', NULL, '2026-09-01T14:08:00Z'),
		(7, 6, 'shipped', 'Calle Mayor 7, Madrid', NULL, '2026-09-14T19:21:00Z'),
		(8, 7, 'paid', '44 MG Road, Bengaluru', NULL, '2026-09-29T06:45:00Z'),
		(9, 3, 'delivered', 'Via Roma 21, Milan', NULL, '2026-10-05T17:12:00Z'),
		(10, 8, 'pending', '500 Market St, San Francisco', 'Call before delivery', '2026-10-17T22:36:00Z'),
		(11, 2, 'shipped', 'Torstraße 88, Berlin', NULL, '2026-10-28T08:59:00Z'),
		(12, 7, 'delivered', '44 MG Road, Bengaluru', NULL, '2026-11-06T11:27:00Z'),
		(13, 5, 'pending', 'Bağdat Cd. 155, Istanbul', NULL, '2026-11-20T15:03:00Z'),
		(14, 1, 'paid', '12 Admiralty Way, Lagos', NULL, '2026-12-01T09:48:00Z')`,
	`INSERT INTO order_items (id, order_id, product_id, quantity, unit_price) VALUES
		(1, 1, 1, 1, 129.0), (2, 1, 2, 1, 49.5),
		(3, 2, 3, 2, 399.99),
		(4, 3, 4, 1, 249.0), (5, 3, 8, 1, 24.0),
		(6, 4, 6, 1, 189.0), (7, 4, 7, 2, 39.0),
		(8, 5, 5, 1, 79.9),
		(9, 6, 1, 1, 129.0), (10, 6, 8, 2, 24.0),
		(11, 7, 9, 1, 149.0),
		(12, 8, 3, 1, 399.99), (13, 8, 6, 1, 189.0), (14, 8, 2, 1, 49.5),
		(15, 9, 4, 1, 249.0),
		(16, 10, 7, 1, 39.0), (17, 10, 8, 1, 24.0),
		(18, 11, 2, 3, 49.5),
		(19, 12, 1, 2, 129.0), (20, 12, 9, 1, 149.0),
		(21, 13, 5, 1, 79.9),
		(22, 14, 3, 1, 399.99), (23, 14, 4, 1, 249.0), (24, 14, 7, 1, 39.0)`,
];

/**
 * Writes the sample over whatever `file` holds, in one transaction. The file is never renamed or
 * removed: libSQL holds it open after `close()` until the client is garbage collected, and Windows
 * refuses both for an open file.
 */
const seed = async (file: string) => {
	await mkdir(stateDir(), { recursive: true, mode: 0o700 });
	const { createClient } = await loadDriver("sqlite");
	const client = createClient({ url: pathToFileURL(file).href });

	try {
		// Virtual tables (rootpage 0) go first and take their shadow tables with them.
		const { rows } = await client.execute(
			"SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT GLOB 'sqlite_*' ORDER BY rootpage",
		);

		// Foreign keys are off inside migrate(), so tables drop in any order.
		await client.migrate([
			...rows.map(
				({ type, name }) => `DROP ${type} IF EXISTS ${quoteSqliteIdent(String(name))}`,
			),
			...SEED,
		]);
	} finally {
		client.close();
	}
};

let seeding: Promise<void> | undefined;

/**
 * The sample SQLite file in the state directory, seeded on first use and reused after, edits
 * included; {@link resetSampleDatabase} starts it over.
 */
export const sampleDatabaseUrl = async (): Promise<string> => {
	const file = sampleDatabaseFile();

	const seedOnce = async () => {
		// A failed seed rolls back to an empty file.
		const { size } = await stat(file).catch(() => ({ size: 0 }));

		if (size === 0) await seed(file);
	};

	// Two clicks at once seed once.
	seeding ??= seedOnce().finally(() => {
		seeding = undefined;
	});
	await seeding;

	return `sqlite://${file}`;
};

/**
 * Seeds the sample again over the user's edits, then opens it; resolves to its connection id.
 * Every tab with the sample open is closed first; those tabs are told the connection closed.
 */
export const resetSampleDatabase = async (): Promise<string> => {
	const file = sampleDatabaseFile();

	await queued(async () => {
		for (const [id, open] of listOpenConnections()) {
			if (isSampleDatabaseUrl(open.url)) await closeConnection(id);
		}

		await seed(file);
	});

	return connect(`sqlite://${file}`, { name: SAMPLE_DATABASE_NAME });
};
