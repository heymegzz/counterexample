# Contributing

Start with the [development setup](README.md#try-it-locally). Changes to the test engine should include an executable failure and an expected outcome.

1. Reproduce with a small synthetic fixture. Remove identifiers from real systems, secrets and unrelated data.
2. Describe the intended semantics, especially duplicate counts, NULL, column positions and ordering. Include a passing control.
3. Run `ruff check apps/api packages/engine tests benchmarks examples`, `mypy packages apps/api`, `pytest --cov=counterexample --cov-branch`, `npm run lint`, `npm run build` and `CI=1 npm test`.
4. If semantics changed, review `python tests/parity.py` and the resulting diff against the browser outputs. Explain any engine-specific differences before accepting changed golden data.
5. Use a focused branch and a Conventional Commit. Explain the witness, root cause, risk, test command and limitations in the pull request.

For new examples, update the generator in examples, regenerate the bundle, add a native assertion and check the browser contract. Run the benchmark separately from the normal smoke suite when changing generation. Separate remeasured latency from committed baselines.
