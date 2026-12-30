import pytest
from counterexample.artifacts import render
from counterexample.execute import execute
from counterexample.schema import schema


def test_child_first_replay_uses_checked_ddl_and_ordered_parameters():
    ddl = """CREATE TABLE child (id INT PRIMARY KEY, pid INT REFERENCES parent(id));
            CREATE TABLE parent(id INT PRIMARY KEY, label VARCHAR);"""
    data = {
        "child": [dict(id=2, pid=1)],
        "parent": [dict(id=1, label="quoted ' value")],
    }
    sql = "select count(*) from child"
    assert execute(ddl, data, [sql])[0]["rows"] == [(1,)]
    script = render(
        dict(ddl=ddl, data=data, reference=sql, candidate="select 0"), "sql"
    )
    assert script.index("CREATE TABLE parent") < script.index("CREATE TABLE child")
    assert "quoted '' value" in script


@pytest.mark.parametrize(
    "text",
    [
        "CREATE TABLE s.records(id INT)",
        "CREATE TEMPORARY TABLE users(id INT)",
        "CREATE OR REPLACE TABLE users(id INT)",
        "CREATE TABLE users(id INT CHECK(nope>0))",
        "CREATE TABLE IF NOT EXISTS users(id INT)",
    ],
)
def test_plain_ddl(text):
    with pytest.raises(ValueError):
        schema(text)
