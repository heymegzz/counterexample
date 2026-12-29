import pytest
from counterexample.analysis import analyze
from counterexample.compare import diff
from counterexample.execute import execute
from counterexample.generate import generate
from counterexample.reduce import minimize
from counterexample.relations import invariant, transform
from counterexample.schema import schema
from counterexample.search import compare, search


def test_contracts():
    assert invariant([(1,), (2,)], "unique")
    assert not invariant([(None,)], "unique")
    assert invariant([(None,), (1,), (1,)], "count", expected=1)
    assert invariant([(1,)], "retain", expected=1)
    assert invariant([(1,), (2,)], "total", expected=3)
    assert not invariant([(-1,)], "nonnegative")
    assert invariant([(1, 2)], "lte")
    with pytest.raises(ValueError):
        invariant([], "no")


def test_transformations():
    data = dict(t=[dict(id=1, x=10)])
    assert transform(data, "permute") == data
    assert len(transform(data, "append", "t", record=dict(id=2, x=1))["t"]) == 2
    assert transform(data, "double", "t", "x")["t"][0]["x"] == "20"
    assert transform(data, "split", "t", "x", dict(id=2))["t"] == [
        dict(id=1, x="5"),
        dict(id=2, x="5"),
    ]
    with pytest.raises(ValueError):
        transform(dict(t=[dict(x=1)]), "split", "t", "x", dict(id=2))
    with pytest.raises(ValueError):
        transform(data, "append", "t")
    assert data["t"][0]["x"] == 10


ddl = "CREATE TABLE t(id INT PRIMARY KEY,x INT)"


def test_limits():
    with pytest.raises(ValueError):
        execute(ddl, {}, ["SELECT 1"])
    with pytest.raises(ValueError):
        execute(ddl, dict(t=[{}]), ["SELECT 1"])
    with pytest.raises(ValueError):
        execute(
            ddl,
            dict(t=[dict(id=i, x=0) for i in range(24)]),
            ["SELECT a.id FROM t a CROSS JOIN t b"],
        )
    with pytest.raises(ValueError):
        generate(schema(ddl), [], 0, 0, 0)
    with pytest.raises(ValueError):
        analyze(" " * 8100)
    with pytest.raises(ValueError):
        analyze("select * from main.t")
    with pytest.raises(ValueError):
        search(ddl, "SELECT 1", "SELECT 1", budget=0)


def test_types_and_order():
    assert (
        compare(ddl, {"t": []}, "SELECT TRUE", "SELECT 1")["category"] == "incompatible"
    )
    assert diff([(None,), (1,)], [(1,), (None,)])["category"] == "match"
    assert diff([(1,), (1,)], [(1,), (2,)], False, "0.01")["category"] == "changed"
    with pytest.raises(ValueError):
        diff([], [], False, -1)
    assert diff([(1,)], [(1,), (2,)], True)["category"] == "extra"
    assert search(ddl, "SELECT 2", "SELECT 1", shrink=False)["category"] == "decrease"
    with pytest.raises(ValueError):
        minimize(dict(t=[]), lambda d: "match")
    assert minimize(dict(t=[1, 2, 3]), lambda d: "missing", 1)["iterations"] == 1


@pytest.mark.parametrize(
    "ddl",
    [
        "create table t(v varchar default 'x', a int check(a>=0), b boolean, a_day date, x decimal(5,2),unique(a,v))",
        "create table x(a int,b int,primary key(a,b));create table y(l int,k int, foreign key(l,k) references x(a,b))",
        "create table t(x int unique not null,y int default 5)",
    ],
)
def test_valid_schema(ddl):
    assert schema(ddl)


@pytest.mark.parametrize(
    "ddl",
    [
        'create table "a b"(a int)',
        "CREATE TABLE t(a int);CREATE TABLE t(b int)",
        "CREATE TABLE t(a int,primary key(b))",
        "CREATE TABLE t(x int,unique(k))",
        "CREATE TABLE t(id int primary key);CREATE TABLE b(x varchar references t(id))",
        "CREATE TABLE t(id int primary key);CREATE TABLE b(x int references t(unknown))",
        "CREATE TABLE t(x int default random())",
        "create table t(x int check(x IN (1,2)))",
    ],
)
def test_key_errors(ddl):
    with pytest.raises((ValueError, KeyError)):
        schema(ddl)
