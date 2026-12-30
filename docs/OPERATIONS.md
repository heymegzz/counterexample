# Catalog service and deployment

## Run locally

The Vite page works using static examples. The following steps enable public versioned examples, benchmark data and API docs locally. Run from the repository root after the Python setup in the README.

~~~sh
alembic upgrade head
python -m apps.api.seed
uvicorn apps.api.main:api --host 127.0.0.1 --port 8000 --no-access-log
~~~

The developer database defaults to SQLite. To use PostgreSQL, set DATABASE_URL in the shell before migration. The script never loads a production URL from the repository. Local testing should target a new empty database. Use a separate shell for the UI.

~~~sh
VITE_API_URL=http://127.0.0.1:8000 npm run dev
~~~

**Origins** are comma-separated, exact protocol, host and port strings with no trailing slash. Use the supplied environment template as a checklist. Variables prefixed with VITE are public. This application only needs the public API URL in the bundle.

## API

[OpenAPI](https://counterexample-catalog.onrender.com/openapi.json) · [Interactive docs](https://counterexample-catalog.onrender.com/docs) · [Readiness](https://counterexample-catalog.onrender.com/ready)

| Route | Check |
| --- | --- |
| [GET /health](https://counterexample-catalog.onrender.com/health) | Process alive, no database query |
| [GET /ready](https://counterexample-catalog.onrender.com/ready) | Open a connection, check migration revision and confirm at least one row |
| [GET /api/v1/version](https://counterexample-catalog.onrender.com/api/v1/version) | Current service version and scope |
| [GET /api/v1/examples](https://counterexample-catalog.onrender.com/api/v1/examples?limit=15) | Ordered public examples. Default 15 per page, limit 1–50, offset 0–10,000 |
| [GET /api/v1/examples/fanout](https://counterexample-catalog.onrender.com/api/v1/examples/fanout) | One schema, query pair, witness and teaching note |
| [GET /api/v1/benchmarks](https://counterexample-catalog.onrender.com/api/v1/benchmarks) | Versioned public reports using the same paging rules |
| [GET /api/v1/benchmarks/bench-v1](https://counterexample-catalog.onrender.com/api/v1/benchmarks/bench-v1) | First search experiment and scheduler splits |

The API rejects invalid slugs or query bounds with 422. A missing identifier returns 404. POST against the example route returns 405. Catalog routes allow 90 requests per client per minute in one process, backed by an in-memory set of at most 2,048 client windows. Return 429 on saturation. There is a 12-second request deadline and a separate database connection timeout. Cold service startup happens before request middleware. Use GET and allow a first cold request to retry on demand.

## Production

The frontend uses [Vercel Hobby](https://vercel.com/docs/plans/hobby) with Git integration from main. Vite builds at repository root with `npm run build` and outputs dist. Use the local WASM URL, the SPA rewrite and immutable hashed assets in [vercel.json](../vercel.json). To move the API, update both VITE_API_URL and the CSP allowlist. Keep dependencies local to the Vite build. Test a hard reload on /playground and /docs/algorithms.

The [Render blueprint](../render.yaml) specifies the free Python service. Bind to PORT, use /health as the health check and set WEB_ORIGINS to https://counterexample-sql.vercel.app. Store DATABASE_URL as an encrypted environment setting. The service uses a Neon login dedicated to reading. Set application dependencies from apps/api/requirements.txt. Migration privileges belong to the release operator. The service cannot migrate or seed itself with this restricted role.

Use a dedicated [Neon](https://neon.com/docs/security/security-overview) free project and a direct URL for migrations. Use an isolated migration shell. Run Alembic and the seed command with the owner role. Grant a fresh reader CONNECT on that project database, USAGE on public, and SELECT on catalog and alembic_version. Create the reader password in the provider or an approved secret manager. Never embed it in SQL examples, a client environment or YAML.

The connection factory uses PostgreSQL over verified TLS, a small SQLAlchemy pool, pre-ping and recycling. Use separate read and owner URLs. Provider-only pooling can reduce direct connection pressure. Check connection limits before increasing workers. SQLAlchemy hides parameters. Access logs omit query strings. The production API reports readiness independently of service health.

### Persistence drill

1. Record /ready and the full JSON of /api/v1/examples and /api/v1/benchmarks. Compare against the committed cases and report after sorting by identifier.
2. Redeploy the API with its read-only role. Confirm the new process reaches ready. Check that both payloads survived. Verify the frontend footer can report an online catalog and the examples page opens a witness.
3. Abort requests to /api/v1/* in an isolated browser. Confirm the demo and workbench still run. A cold start may select the bundled snapshot. Reload after the service wakes for a fresh check.
4. For a schema change, back up the project, apply migrations with the owner and reseed exactly once. Roll back the application to a compatible revision if readiness fails. Downgrading to base drops the catalog. Exercise that only on a disposable database.

### Limits and cost

The selected Hobby, Free and Free services have no required recurring charge within the current allowances. [Render free services](https://render.com/docs/free) and database compute may sleep. The frontend gives the metadata request 4.5 seconds before using bundled data. Service availability, start latency and quotas can change. There is no keep-warm loop, paid monitoring, external inference or automatic upgrade path in this code. A production team with a commercial workload should review the [Hobby terms](https://vercel.com/docs/plans/hobby) before expanding usage.

For a release check, build locally, run native and browser tests, inspect the matching GitHub Actions run and both deployment revisions, then set CE_BASE_URL to the public site for the Playwright suite. Cookies and storage start fresh for each test. A protected preview requires authorization. The public site is verified without preview credentials.
