"""A deliberately small PostgreSQL SELECT subset, backed by server validation."""
from sqlglot import condition, exp, parse
from sqlglot.errors import SqlglotError

from .database import TABLES

ALLOWED = {
    exp.Select, exp.From, exp.Table, exp.TableAlias, exp.Identifier, exp.Column,
    exp.Star, exp.Alias, exp.Where, exp.Join, exp.Group, exp.Having, exp.Order,
    exp.Ordered, exp.Limit, exp.Literal, exp.Boolean, exp.Null, exp.Paren,
    exp.And, exp.Or, exp.Not, exp.Is, exp.In, exp.Subquery, exp.Between,
    exp.EQ, exp.NEQ, exp.GT, exp.GTE, exp.LT, exp.LTE,
    exp.Sum, exp.Count, exp.Max, exp.Min, exp.Avg, exp.Extract, exp.Var,
}


class Unsupported(ValueError):
    pass


def require(ok):
    if not ok:
        raise Unsupported("outside the supported SELECT subset")


def validate(query):
    require(isinstance(query, str) and 0 < len(query.encode()) <= 8192)
    require(query.isascii() and not any(c in query for c in
            (";", "--", "/*", "$", "\\", '"', "\x00", "::", "[", "]")))
    try:
        statements = parse(query, read="postgres")
        require(len(statements) == 1 and type(statements[0]) is exp.Select)
        root = statements[0]
        nodes = list(root.walk())
        require(len(list(root.find_all(exp.Select))) <= 2)
        require(len(nodes) <= 300)
        for node in nodes:
            require(type(node) in ALLOWED and node.depth <= 32)
            if isinstance(node, exp.Select):
                require(node.args.get("from_") and not node.args.get("locks"))
                if node is not root:
                    require(isinstance(node.parent, exp.Subquery)
                            and isinstance(node.parent.parent, exp.In)
                            and not node.args.get("order") and not node.args.get("limit"))
            elif isinstance(node, exp.Table):
                require(not node.catalog and node.db.lower() in ("", "shop")
                        and type(node.this) is exp.Identifier and node.name.lower() in TABLES)
            elif isinstance(node, exp.Join):
                require((node.side, node.kind) in (("", ""), ("", "INNER"), ("LEFT", ""), ("LEFT", "OUTER"))
                        and not node.method and type(node.args.get("on")) is exp.EQ
                        and all(type(x) is exp.Column for x in
                                (node.args["on"].left, node.args["on"].right)))
                if node.side == "LEFT":
                    on = node.args["on"]
                    require(len(node.parent.args["joins"]) == 1
                            and {on.left.table.lower(), on.right.table.lower()} ==
                            {node.this.alias_or_name.lower(),
                             node.parent.args["from_"].this.alias_or_name.lower()}
                            and "id" in (on.left.name.lower(), on.right.name.lower()))
            elif isinstance(node, exp.Extract):
                require(node.this.name.upper() == "YEAR" and type(node.expression) is exp.Column)
            elif isinstance(node, exp.Var):
                require(isinstance(node.parent, exp.Extract))
            elif isinstance(node, exp.Column):
                require(not node.catalog and not node.db)
            elif isinstance(node, exp.TableAlias):
                require(not node.args.get("columns"))
            elif isinstance(node, exp.Identifier):
                require(len(node.name) <= 63 and not node.quoted)
            elif isinstance(node, exp.Limit):
                value = node.expression
                require(node.parent is root and root.args.get("order") and
                        isinstance(value, exp.Literal) and value.is_int and
                        1 <= int(value.this) <= 10000)
        # A base-table primary key breaks all ties. Reject alias shadowing and joins.
        if order := root.args.get("order"):
            require(not any(root.args.get(k) for k in ("joins", "group"))
                    and not root.find(exp.Alias)
                    and all(type(x.this) is exp.Column for x in order.expressions)
                    and any(x.this.name.lower() == "id" for x in order.expressions))
        return root
    except (SqlglotError, RecursionError, OverflowError) as error:
        raise Unsupported("parse failed") from error


def year_range(query, column_oid):
    """Only a whole, unqualified WHERE equality on orders.created_on (DATE)."""
    tree = validate(query)
    table = tree.args["from_"].this
    where = tree.args.get("where")
    if (column_oid != 1082 or table.name.lower() != "orders" or table.alias
            or tree.args.get("joins") or not where or type(where.this) is not exp.EQ):
        return None
    left, right = where.this.left, where.this.right
    if (type(left) is not exp.Extract or left.expression.table
            or left.expression.name.lower() != "created_on"
            or type(right) is not exp.Literal or not right.is_int
            or not 1000 <= int(right.this) <= 9998):
        return None
    year = int(right.this)
    where.set("this", condition(
        f"created_on >= '{year}-01-01' AND created_on < '{year+1}-01-01'",
        dialect="postgres"))
    candidate = tree.sql(dialect="postgres")
    validate(candidate)
    return candidate
