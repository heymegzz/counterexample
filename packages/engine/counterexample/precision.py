from decimal import localcontext
from functools import wraps


def precise(operation):
    """Keep arithmetic local to this operation, including under concurrent CLI use."""

    @wraps(operation)
    def call(*args, **kwargs):
        with localcontext() as ctx:
            ctx.prec = 720
            return operation(*args, **kwargs)

    return call
