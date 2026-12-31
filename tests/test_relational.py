import pytest
from counterexample.generate import generate
from counterexample.schema import schema
from counterexample.search import compare, search


def probe(ddl, a, b, **options):
    r = search(ddl, a, b, budget=options.pop("budget", 8), **options)
    assert r["category"] not in ("match", "inconclusive", "incompatible")
    assert compare(ddl, r["data"], a, b)["category"] != "match"
    return r["data"]


@pytest.mark.parametrize(
    "limit",
    [
        73,
        0,
        -501,
        2147483647,
        -2147483648,
        9007199254740993,
        9223372036854775807,
        -9223372036854775808,
    ],
)
def test_key_is_not_a_row_number(limit):
    q = "SELECT i.sku FROM inventory i WHERE i.sku"
    d = probe(
        "create table inventory(sku BIGINT PRIMARY KEY, units int not null)",
        f"{q}>={limit}",
        f"{q}>{limit}",
        rows=1,
        budget=3,
    )
    assert str(d["inventory"][0]["sku"]) == str(limit)


@pytest.mark.parametrize("column", ["student_id", "course_id"])
@pytest.mark.parametrize("key", ["PRIMARY KEY", "UNIQUE"])
def test_registration_components(column, key):
    ddl = f"CREATE TABLE enrollment(student_id INT NOT NULL,course_id INT NOT NULL,{key}(student_id,course_id))"
    d = probe(
        ddl,
        f"SELECT COUNT(DISTINCT {column}) FROM enrollment",
        "SELECT COUNT(*) FROM enrollment",
    )
    assert len(d["enrollment"]) == 2
    assert len({r[column] for r in d["enrollment"]}) == 1
    assert len({tuple(r.values()) for r in d["enrollment"]}) == 2


def test_cross_warehouse():
    ddl = """CREATE TABLE stores(region INT, depot INT, PRIMARY KEY(region,depot));
 CREATE TABLE products(code VARCHAR PRIMARY KEY);
 CREATE TABLE stock(region INT,depot INT,code VARCHAR REFERENCES products(code),units INT CHECK(units>=0), PRIMARY KEY(region,depot,code), FOREIGN KEY(region,depot) REFERENCES stores(region,depot))"""
    data = probe(
        ddl,
        "SELECT COUNT(DISTINCT code) FROM stock",
        "SELECT COUNT(*) FROM stock",
        budget=12,
    )
    assert len(data["stock"]) == 2
    assert len(data["products"]) == 1
    assert len(data["stores"]) == 2


@pytest.mark.parametrize(
    "kind,threshold",
    [
        ("DATE", "2024-02-29"),
        ("TIMESTAMP", "2026-07-01 12:34:56"),
        ("VARCHAR", "pkg-072"),
        ("DECIMAL(38,18)", "50000000000000000000.123456789012345678"),
    ],
)
def test_noninteger_primary_key(kind, threshold):
    q = "SELECT k FROM parcels WHERE k"
    x = "'" + threshold + "'" if kind[0] != "D" or kind == "DATE" else threshold
    probe(
        f"create table parcels(k {kind} primary key)",
        q + ">=" + x,
        q + ">" + x,
        budget=4,
    )


def test_repeated_money_under_joint_constraints():
    ddl = "create table invoice(id int primary key, owner int, amount decimal(9,2) NOT NULL check(amount>0),unique(owner,id))"
    probe(
        ddl,
        "SELECT SUM(amount) FROM invoice",
        "SELECT SUM(DISTINCT amount) FROM invoice",
    )


def test_filter_literals_stay_local():
    ddl = "CREATE TABLE orders(id INT PRIMARY KEY, customer_name VARCHAR NOT NULL, status VARCHAR NOT NULL, amount INT CHECK(amount>0))"
    q = "SELECT id FROM orders WHERE status='refunded' AND amount"
    d = probe(ddl, q + ">=321", q + ">321", budget=4)
    assert d["orders"][0]["customer_name"] != "refunded"


def test_distinct_shape_under_many_to_many():
    ddl = "create table people(uid int primary key); create table roles(rid int primary key);create table access_map(uid int references people(uid),rid int references roles(rid),primary key(uid,rid))"
    d = probe(
        ddl,
        "SELECT COUNT(DISTINCT uid) FROM access_map",
        "SELECT COUNT(*) FROM access_map",
    )
    assert len(d["access_map"]) == 2


def test_null_reference_while_parent_empty():
    ddl = "create table agencies(id int primary key);create table tasks(id int primary key,owner int references agencies(id))"
    d = generate(schema(ddl), [], 42, 5)
    assert d["tasks"] and not d["agencies"] and d["tasks"][0]["owner"] is None
    assert (
        compare(ddl, d, "SELECT id FROM tasks", "SELECT id FROM tasks")["category"]
        == "match"
    )
