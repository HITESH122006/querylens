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
-- Present on both clones for the sargability experiment.
CREATE INDEX orders_date ON orders(created_on);
