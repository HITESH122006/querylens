export const examples = {
  simple: "SELECT id,name FROM categories",
  lookup: "SELECT id,price FROM products WHERE id=42",
  selective: "SELECT id,amount FROM orders WHERE customer_id=814",
  empty: "SELECT id FROM orders WHERE customer_id=1000001",
  broad: "SELECT id FROM orders WHERE status='paid'",
  correlated: "SELECT id FROM orders WHERE status='refunded' AND refunded=TRUE",
  nulls: "SELECT city,email FROM customers WHERE city IS NULL",
  date: "SELECT id,amount FROM orders WHERE created_on='2023-01-01'",
  range:
    "SELECT id,created_on FROM orders WHERE created_on>='2023-01-01' AND created_on<'2024-01-01'",
  year: "SELECT id,created_on FROM orders WHERE EXTRACT(YEAR FROM created_on)=2023",
  ordered: "SELECT id,name FROM products ORDER BY price DESC,id LIMIT 15",
  aggregate: "SELECT min(price),max(price),avg(price) FROM products",
  group:
    "SELECT status,count(*) FROM orders GROUP BY status HAVING count(*)>100",
  revenue:
    "SELECT status,sum(amount) FROM shop.orders GROUP BY status ORDER BY status",
  pointJoin:
    "SELECT o.id,c.city FROM orders o INNER JOIN customers c ON c.id=o.customer_id WHERE o.id=12",
  join: "SELECT c.id,p.name FROM categories c JOIN products p ON p.category_id=c.id",
  multi:
    "SELECT c.name,count(*) FROM order_items i JOIN products p ON i.product_id=p.id JOIN categories c ON c.id=p.category_id GROUP BY c.name ORDER BY c.name",
  lines:
    "SELECT i.id,p.name FROM order_items i INNER JOIN products p ON p.id=i.product_id WHERE i.id BETWEEN 2 AND 8",
  primary: "SELECT id FROM orders ORDER BY id LIMIT 10",
};
export const errors = {
  column: "SELECT nonexistent FROM orders",
  table: "SELECT id FROM missing",
  syntax: "SELECT FROM WHERE",
  datatype: "SELECT id FROM orders WHERE id='oops'",
  multiple: "SELECT id FROM orders; SELECT id FROM products",
  write: "DELETE FROM orders",
  schema: "SELECT * FROM pg_catalog.pg_class",
  call: "SELECT pg_sleep(1) FROM categories",
  lock: "SELECT * FROM products FOR UPDATE",
  size: "SELECT id FROM orders" + " ".repeat(8192),
};
