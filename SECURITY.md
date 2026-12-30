# Security

Use the [private advisory form](https://github.com/heymegzz/counterexample/security/advisories/new) to report a security issue. Include an isolated synthetic example, runtime, browser version, expected boundary and observed behavior. If private reporting is unavailable, request a private contact through the maintainer profile. Keep sensitive details out of public issues.

The current release line is 0.1.x. See [Security model](docs/SECURITY_MODEL.md) and [Operations](docs/OPERATIONS.md). The CLI operates on trusted local files. Public hosting should never offer a general-purpose native SQL endpoint.

If a project credential is exposed, revoke it at the source, replace it in the host secret manager, redeploy and check readiness and database permissions before resuming service. Review every previously distributed artifact. Removing a credential from the latest commit is insufficient.
