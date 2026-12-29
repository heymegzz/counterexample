import json
from pathlib import Path
import pytest
from hypothesis import given,settings
from counterexample.schema import schema
from counterexample.generate import fixtures,generate,values
from counterexample.search import compare,search
from counterexample.compare import diff
from counterexample.analysis import analyze

cases=json.loads(Path("examples/cases.json").read_text())

@pytest.mark.parametrize("case",cases,ids=lambda c:c["id"])
def test_known(case):
    result=compare(case["ddl"],case["data"],case["reference"],case["candidate"],case.get("ordered",False))
    assert result["category"] in ("changed","extra","missing")
    if case["id"]=="fanout":
        assert result["left"]["rows"]==[(100,)]
        assert result["right"]["rows"]==[(200,)]
    if case["id"]=="attribution":
        assert sum(x[1] for x in result["left"]["rows"])==sum(x[1] for x in result["right"]["rows"])==1000
    if case["id"]=="null":
        assert result["right"]["rows"]==[]

def test_bag():
    assert diff([(1,),(2,)],[(2,),(1,)])["category"]=="match"
    assert diff([(1,)],[(1,),(1,)])["extra"]==[(1,)]
    assert diff([(1,),(2,)],[(2,),(1,)],True)["category"]=="changed"
    assert diff([(1,),(0,)],[(1,),(2,)],False,1)["category"]=="match"
    assert diff([(None,)],[(0,)],False,.1)["category"]=="changed"

def test_replay():
    c=cases[1]
    args=c["ddl"],c["reference"],c["candidate"]
    result=search(*args)
    assert result["initial"]>result["final"]==2
    assert result["data"]==search(*args)["data"]
    assert search(*args[:2],args[1],budget=3)["category"]=="match"
