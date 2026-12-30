# Distribution notes

The MIT license applies to this project's original work. Installed software keeps its own terms. Redistributors should carry the applicable notices with any binary bundle. The browser assets use locally packaged fonts and original artwork.

| Component | Use and licensing |
| --- | --- |
| DuckDB, DuckDB-Wasm, Apache Arrow | Embedded execution and tabular transport. MIT for DuckDB and its JS bindings. Arrow uses Apache 2.0. |
| pgsql-ast-parser, SQLGlot, decimal.js | Syntax validation, literal analysis and decimal arithmetic. MIT. |
| React, React Router, CodeMirror, Vite, YAML | UI, routes, accessible code editing, bundling and fixture export. MIT. |
| Geist, IBM Plex Mono, Instrument Serif | Locally bundled fonts distributed under the SIL Open Font License. |
| Lucide | ISC with the upstream Feather notice. |
| SQLAlchemy, FastAPI, Alembic, psycopg | Metadata service and migrations. MIT and LGPL-3.0 for psycopg. The driver is installed separately on the server. |
| Scikit-learn and Hypothesis | Local scheduling experiments and property tests. BSD-3-Clause and MPL-2.0 respectively. |
| Playwright, axe and Lighthouse | Automated testing. Apache-2.0, MPL-2.0 and Apache-2.0 respectively. |

Inspect exact dependencies with `npm ls --all` and `pip list`. See [npm's lock](package-lock.json) and [the Python environment](requirements.lock). Local testing requires no paid inference or proprietary model weights.
