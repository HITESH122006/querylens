import pytest
import psycopg

from feasibility.database import reader
from feasibility.plan_extractor import explain
from feasibility.sql_validation import Unsupported, validate, year_range

GOOD = [
    "SELECT * FROM customers",
    "SELECT id FROM shop.orders",
    "SELECT city AS place FROM customers WHERE active = TRUE",
    "SELECT id FROM customers WHERE city IS NULL",
    "SELECT id FROM customers WHERE city IS NOT NULL",
    "SELECT id FROM orders WHERE amount BETWEEN 10 AND 20",
    "SELECT id FROM orders WHERE status IN ('paid', 'pending')",
    "SELECT id FROM orders WHERE refunded = FALSE AND amount > 50",
    "SELECT id FROM products WHERE price >= 15 OR price <= 5",
    "SELECT id FROM categories WHERE name <> 'Misc'",
    "SELECT count(*) FROM orders",
    "SELECT min(created_on) FROM orders",
    "SELECT max(price) FROM products",
    "SELECT avg(amount) FROM orders",
    "SELECT sum(quantity) FROM order_items",
    "SELECT status, count(*) FROM orders GROUP BY status HAVING count(*) > 2",
    "SELECT customer_id, sum(amount) FROM orders GROUP BY customer_id",
    "SELECT o.id, c.city FROM orders o JOIN customers c ON c.id=o.customer_id",
    "SELECT c.id, o.id FROM customers c LEFT JOIN orders o ON o.customer_id=c.id",
    "SELECT i.id FROM order_items i INNER JOIN products p ON p.id=i.product_id",
    "SELECT id FROM orders WHERE customer_id IN (SELECT id FROM customers WHERE active)",
    "SELECT id FROM products ORDER BY price, id LIMIT 12",
    "SELECT name FROM categories ORDER BY id DESC",
    "SELECT id FROM orders WHERE EXTRACT(YEAR FROM created_on)=2023",
    "SELECT created_on FROM orders WHERE created_on >= '2020-01-01'",
    "SELECT id, refunded FROM orders WHERE NOT refunded",
    "SELECT id FROM customers WHERE (active OR city IS NULL) AND id < 10",
    "SELECT order_id FROM order_items WHERE quantity = 3",
    "SELECT name FROM products WHERE category_id = 1",
    "SELECT id FROM customers ORDER BY id LIMIT 1",
    "SELECT id, email FROM customers WHERE id IN (1,2,3)",
    "SELECT count(city) FROM customers",
]
BAD = [
    "", "SELECT 1", "DELETE FROM orders", "UPDATE customers SET active=TRUE",
    "DROP TABLE orders", "INSERT INTO orders VALUES (1)", "BEGIN", "ROLLBACK",
    "COMMIT", "SET ROLE postgres", "COPY customers TO STDOUT", "VACUUM orders",
    "SELECT * FROM orders; SELECT * FROM customers", "SELECT * INTO x FROM orders",
    "SELECT * FROM orders FOR UPDATE", "SELECT * FROM customers FOR SHARE",
    "WITH x AS (DELETE FROM orders RETURNING *) SELECT * FROM x",
    "WITH RECURSIVE x AS (SELECT * FROM orders) SELECT * FROM x",
    "SELECT pg_sleep(1) FROM orders", "SELECT random() FROM orders",
    "SELECT current_user FROM customers", "SELECT * FROM pg_catalog.pg_class",
    "SELECT * FROM public.orders", "SELECT * FROM other.shop.orders",
    "SELECT id FROM orders UNION SELECT id FROM products",
    "SELECT * FROM generate_series(1,4)", "SELECT * FROM orders LIMIT 1",
    "SELECT id FROM orders ORDER BY status LIMIT 2",
    "SELECT id FROM orders ORDER BY id LIMIT 10001",
    "SELECT * FROM orders CROSS JOIN customers",
    "SELECT * FROM orders o FULL JOIN customers c ON c.id=o.customer_id",
    "SELECT * FROM orders o LEFT JOIN customers c ON TRUE",
    "SELECT row_number() OVER () FROM orders", "SELECT pg_catalog.count(*) FROM orders",
    "SELECT amount::float FROM orders", "SELECT * FROM orders -- comment",
    "SELECT * FROM orders WHERE", "SELECT id FROM orders ORDER BY random()",
    "SELECT status AS id FROM orders ORDER BY id LIMIT 1", "x"*8193,
    "SELECT * FROM orders, products", "SELECT * FROM orders OFFSET 1",
]


@pytest.mark.parametrize("query", GOOD)
def test_supported(query):
    validate(query)


@pytest.mark.parametrize("query", BAD)
def test_reject(query):
    with pytest.raises(Unsupported):
        validate(query)


@pytest.mark.integration
@pytest.mark.parametrize("query", GOOD)
def test_server_accepts(query):
    with reader("baseline") as conn:
        assert explain(conn, query)["Plan"]


@pytest.mark.integration
def test_server_authority():
    with pytest.raises(psycopg.errors.UndefinedColumn), reader("baseline") as conn:
        explain(conn, "SELECT missing_column FROM customers")


@pytest.mark.parametrize("oid", [1114, 1184, 25, None])
def test_date_only(oid):
    assert year_range(GOOD[23], oid) is None


def test_rewrite_scope():
    for q in [GOOD[23].replace("2023", "9999"), GOOD[23].replace("=", ">"),
              GOOD[23].replace("created_on", "amount"), GOOD[23]+" OR id=2"]:
        assert year_range(q, 1082) is None


def test_left_join_needs_key_and_both_relations():
    for predicate in ("c.id=c.id", "o.customer_id=c.active"):
        with pytest.raises(Unsupported):
            validate("SELECT c.id FROM customers c LEFT JOIN orders o ON "+predicate)
