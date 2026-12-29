from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from hypothesis import strategies as st

def values(kind: str, hints: list, index: int) -> list:
    if kind=="BOOLEAN":
        return [True,False]
    if kind in ("DATE","TIMESTAMP"):
        days=[]
        for v in [*hints,"2025-01-01"]:
            try:
                day=date.fromisoformat(str(v))
                days.extend(str(day+timedelta(days=d)) for d in (0,-1,1))
            except (ValueError,OverflowError):
                continue
        return days
    if kind=="VARCHAR":
        return [v for v in hints if isinstance(v,str)]+["completed","cancelled","A","B","",f"user{index}"]
    precision=int(kind.split(",")[1][:-1]) if "," in kind else 0
    step=Decimal(1).scaleb(-precision)
    nums=[]
    for v in hints:
        try:
            num=Decimal(str(v))
            if num.is_finite() and abs(num)<10**12 and num==num.quantize(step):
                nums.extend(format(num+d,"f") for d in (0,-step,step))
        except InvalidOperation:
            continue
    return nums+[100,50,0,1,-1,500,200,300,index]
