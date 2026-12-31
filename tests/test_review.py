import json
import subprocess

import pytest
from counterexample.artifacts import replay
from counterexample.review import commit, configs, main, read, run, validate


@pytest.fixture()
def project(tmp_path):
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=tmp_path).decode().strip()

    def write(path, sql):
        (tmp_path / path).write_text(sql)

    def revision(msg):
        git("add", "-A")
        git(
            "-c",
            "user.name=Review Suite",
            "-c",
            "user.email=sql@example.invalid",
            "commit",
            "-m",
            msg,
        )
        return git("rev-parse", "HEAD")

    git("init", "-b", "main")
    write("sales.sql", "SELECT SUM(fee) FROM regs")
    write("users.sql", "SELECT COUNT(id) FROM regs")
    write("from.sql", "SELECT id,fee FROM regs")
    write("other.sql", "SELECT id FROM regs")
    write("drop.sql", "SELECT COUNT(DISTINCT fee) FROM regs")
    write("skip.sql", "SELECT 1")
    write(
        "model.sql",
        "create table regs(id int primary key,fee int not null); create table bills(id int primary key,r int references regs(id))",
    )
    write(
        ".counterexample.yml",
        """version: 1
policy: strict
defaults: {budget: 6}
ignore: [skip.sql]
formats: [sql, pytest]
queries:
  sales.sql: {schema: model.sql}
  users.sql: {schema: model.sql}
  from.sql: {schema: model.sql, mode: ordered}
  other.sql: {schema: model.sql}
""",
    )
    base = revision("trusted")
    write("sales.sql", "SELECT SUM(fee) FROM regs x JOIN bills y ON x.id=y.r")
    write("users.sql", "SELECT COUNT(*) FROM regs")
    write("other.sql", "DELETE FROM regs")
    write("skip.sql", "SELECT 0")
    write("draft.sql", "SELECT * FROM regs")
    write("other-orphan.sql", "SELECT id FROM regs")
    git("mv", "from.sql", "renamed.sql")
    git("rm", "drop.sql")
    write(".counterexample.yml", "version: 999")
    write("setup.py", "raise SystemExit(1)")
    bad = revision("change")
    write("sales.sql", "SELECT SUM(x.fee) FROM regs x")
    fixed = revision("fix")
    return tmp_path, base, bad, fixed


def test_git_blobs_and_replay(project, tmp_path):
    root, base, bad, fixed = project
    assert run(root, base, bad, root / "report") == 1
    r = json.loads((root / "report/report.json").read_text())
    records = {x["path"]: x for x in r["entries"]}
    item = records["sales.sql"]
    assert item["status"] == "difference" and item["after"] == 3
    assert len(item["artifacts"]) == 3
    fixture = json.loads((root / "report" / item["artifacts"][0]).read_text())
    assert replay(fixture)["category"] != "match"
    assert records["renamed.sql"]["status"] == "pass"
    assert records["other.sql"]["status"] == "inconclusive"
    assert records["users.sql"]["status"] == "pass"
    assert (
        records["draft.sql"]["status"] == "inconclusive"
        and records["drop.sql"]["status"] == "inconclusive"
    )
    assert records["skip.sql"]["status"] == "ignored"
    assert "SQL" in (root / "report/summary.md").read_text()
    assert (
        main(
            [
                "--repo",
                str(root),
                "--base",
                base,
                "--head",
                fixed,
                "--output",
                str(root / "fixed"),
            ]
        )
        == 0
    )
    assert main(["--repo", str(root), "--base", bad, "--head", fixed]) == 2
    with pytest.raises(ValueError):
        commit(root, "--invalid")
    with pytest.raises(ValueError):
        read(root, base, "../config")
    with pytest.raises(ValueError):
        read(root, base, "users.sql", 1)


@pytest.mark.parametrize(
    "frag",
    [
        "version: 9",
        "policy: silent",
        "ignore: true",
        "formats: [html]",
        "unknown: 2",
        "queries: []",
        "inconclusive: silent",
        "ignore: [true]",
    ],
)
def test_invalid_policy(frag):
    with pytest.raises(ValueError):
        configs("version: 1\nqueries: {}\n" + frag)


@pytest.mark.parametrize(
    "sql",
    [
        "select * from nowhere",
        "select sum(foo) from db.t",
        "select * from read_csv('x')",
        "select 1; select 2",
        "select cast(42 as blob)",
        "select 1 from a join a b on true join a c on true join a d on true join a e on true",
    ],
)
def test_restricted_review(sql):
    with pytest.raises(ValueError):
        validate(sql, {"a": {}})
