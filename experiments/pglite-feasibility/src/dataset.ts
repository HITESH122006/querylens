import type { PGlite } from "@electric-sql/pglite";

export const sizes = {
  small: 250,
  representative: 2000,
  standard: 10000,
} as const;
export type Scale = keyof typeof sizes;
export const tables = [
  "categories",
  "products",
  "customers",
  "orders",
  "order_items",
] as const;
export const seed = 20261219;

// Fixed shop schema and deterministic expressions adapted from feasibility/datasets at fb7d032.
// No connection, provisioning, clone or native setup code is used.
export function generate(scale: Scale) {
  if (!Object.hasOwn(sizes, scale)) throw new Error("Unknown scale");
  const n = sizes[scale];
  return `
CREATE SCHEMA shop;
SET search_path = shop;
CREATE TABLE categories (
  id integer PRIMARY KEY, name text NOT NULL UNIQUE
);
CREATE TABLE products (
  id integer PRIMARY KEY, category_id integer NOT NULL REFERENCES categories,
  name text NOT NULL, price numeric(10,2) NOT NULL CHECK (price > 0)
);
CREATE TABLE customers (
  id integer PRIMARY KEY, email text NOT NULL UNIQUE, city text,
  active boolean NOT NULL, joined_on date NOT NULL
);
CREATE TABLE orders (
  id integer PRIMARY KEY, customer_id integer NOT NULL REFERENCES customers,
  created_on date, status text NOT NULL, refunded boolean NOT NULL,
  amount numeric(12,2) NOT NULL
);
CREATE TABLE order_items (
  id integer PRIMARY KEY, order_id integer NOT NULL REFERENCES orders,
  product_id integer NOT NULL REFERENCES products, quantity smallint NOT NULL,
  unit_price numeric(10,2) NOT NULL
);
CREATE INDEX orders_date ON orders(created_on);

    CREATE FUNCTION pg_temp.draw(i int, salt int) RETURNS bigint
      LANGUAGE SQL IMMUTABLE AS $$
        SELECT ('x'||left(md5(i::text||':'||salt::text||':${seed}'),8))::bit(32)::bigint
      $$;
    INSERT INTO categories SELECT i, 'Category '||i FROM generate_series(1,25) i;
    INSERT INTO products SELECT i, 1+i%25, 'Product '||i,
      (100+pg_temp.draw(i,1)%25000)/100.0 FROM generate_series(1,${n / 2}) i;
    INSERT INTO customers SELECT i, 'c'||i||'@example.invalid',
      CASE WHEN i%9<>0 THEN 'City '||(i%40) END, i%7<>0,
      date '2000-01-01'+(i%1000) FROM generate_series(1,${n}) i;
    CREATE TEMP TABLE lines AS
      SELECT i id, (i-1)/3+1 order_id, (1+pg_temp.draw(i,2)%${n / 2})::int product_id,
             (1+pg_temp.draw(i,3)%4)::smallint quantity
      FROM generate_series(1,${30 * n}) i;
    INSERT INTO orders
      SELECT order_id, CASE WHEN order_id%5=0 THEN 1
            ELSE 1+pg_temp.draw(order_id,4)%${n} END,
        CASE WHEN order_id%37<>0 THEN
          date '2005-01-01'+(pg_temp.draw(order_id,5)%7305)::int END,
        CASE WHEN order_id%50=0 THEN 'refunded'
             WHEN order_id%10=1 THEN 'pending' ELSE 'paid' END,
        order_id%50=0, sum(quantity*price)
      FROM lines JOIN products p ON p.id=product_id GROUP BY order_id ORDER BY order_id;
    INSERT INTO order_items
      SELECT l.*, p.price FROM lines l JOIN products p ON l.product_id=p.id ORDER BY l.id;
    DROP TABLE lines;
    CREATE ROLE viewer NOLOGIN;
    GRANT USAGE ON SCHEMA shop TO viewer;
    GRANT SELECT ON ALL TABLES IN SCHEMA shop TO viewer;
    `;
}

export async function inspect(db: PGlite, scale: Scale) {
  const n = sizes[scale];
  const expected = [25, n / 2, n, 10 * n, 30 * n];
  const counts: Record<string, number> = {};
  for (const [i, table] of tables.entries()) {
    const count = (
      await db.query<{ n: number }>(`SELECT count(*)::int n FROM shop.${table}`)
    ).rows[0].n;
    if (count !== expected[i]) throw new Error("Incorrect count for " + table);
    counts[table] = count;
  }
  const distribution = (
    await db.query(`SELECT count(*) FILTER(WHERE customer_id=1)::int hot,
    count(*) FILTER(WHERE created_on IS NULL)::int undated,
    count(*) FILTER(WHERE status='paid')::int paid,
    count(*) FILTER(WHERE refunded IS DISTINCT FROM (status='refunded'))::int inconsistent
    FROM shop.orders`)
  ).rows[0];
  const indexes = (
    await db.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname='shop' ORDER BY 1",
    )
  ).rows.map((r) => r.indexname);
  return {
    seed,
    counts,
    rows: Object.values(counts).reduce((a, b) => a + b, 0),
    distribution,
    indexes,
  };
}

export async function prepare(db: PGlite, scale: Scale) {
  await db.exec(generate(scale));
  await db.exec(
    "VACUUM (ANALYZE) shop.orders, shop.customers, shop.categories, shop.products, shop.order_items",
  );
  return inspect(db, scale);
}

// Materialize one fixed table at a time through COPY. This audit is outside the readiness clock.
export async function fingerprints(db: PGlite) {
  const hashes: Record<string, string> = {};
  for (const table of tables) {
    const { blob } = await db.query(
      `COPY (SELECT * FROM shop.${table} ORDER BY id) TO '/dev/blob'`,
    );
    if (!blob) throw new Error("COPY did not return a blob");
    const hash = await crypto.subtle.digest(
      "SHA-256",
      await blob.arrayBuffer(),
    );
    hashes[table] = Array.from(new Uint8Array(hash), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
  }
  return hashes;
}

// Compare loading paths on the same synthetic fixture in this disposable worker.
export async function loadProbe(db: PGlite) {
  const fixture = Array.from(
    { length: 2000 },
    (_, i) => [i, "row" + i] as const,
  );
  const blob = new Blob(fixture.map(([i, v]) => i + "\t" + v + "\n"));
  const results = [];
  for (const method of ["parameters", "copy", "sql"]) {
    await db.exec("CREATE TEMP TABLE fixture(id int PRIMARY KEY, value text)");
    const start = performance.now();
    if (method === "parameters") {
      for (let i = 0; i < fixture.length; i += 200) {
        const batch = fixture.slice(i, i + 200);
        const slots = batch.map((_, j) => `($${j * 2 + 1},$${j * 2 + 2})`);
        await db.query(
          "INSERT INTO fixture VALUES " + slots.join(","),
          batch.flat(),
        );
      }
    } else if (method === "copy") {
      await db.query("COPY fixture FROM '/dev/blob'", [], { blob });
    } else {
      await db.exec(
        "INSERT INTO fixture SELECT i,'row'||i FROM generate_series(0,1999) i",
      );
    }
    const ms = performance.now() - start;
    const check = (
      await db.query(
        "SELECT count(*)::int AS n, md5(string_agg(value,',' ORDER BY id)) AS digest FROM fixture",
      )
    ).rows[0];
    results.push({ method, ms, check });
    await db.exec("DROP TABLE fixture");
  }
  return { results, copyBytes: blob.size };
}
