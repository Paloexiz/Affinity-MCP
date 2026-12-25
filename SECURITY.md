# Security Policy

## Supported Versions

Security fixes are maintained for the latest stable release published on `main`.

## Reporting a Vulnerability

Please report security vulnerabilities privately through [GitHub Private Vulnerability Reporting](https://github.com/Paloexiz/Affinity-MCP/security/advisories/new) instead of opening a public issue.

Include a clear description of the impact and steps to reproduce. Omit credentials, API tokens, unredacted logs, and private or confidential document contents.

## Security Model Boundary

By default, the local stdio proxy connects only to `http://localhost:6767` with no built-in authentication or TLS. If you override `AFFINITY_MCP_BASE_URL` to point at a non-local endpoint, securing that transport and access boundary is your responsibility.

Tool calls execute inside Affinity using the permissions granted in Affinity settings (such as Desktop file access and script network access). See [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md) for data-handling and usage boundaries.
