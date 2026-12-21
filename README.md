# pg-ssh-mcp

Connect an MCP client to PostgreSQL over standard input and output (`stdio`). The server supports direct connections and an optional single-hop SSH tunnel. Queries run in read-only mode by default.

## Why this fork?

Use the Inoke fork if you already trust your SSH server through OpenSSH’s `known_hosts` file or want to reuse connection settings from another PostgreSQL MCP server.

[Anton Orlov’s original server](https://github.com/antonorlov/mcp-postgres-server/tree/d75a277848073248c1520045e1f2a8854ddd3eaf) already provides direct PostgreSQL access, single-hop SSH tunneling, SHA256 host-key verification, schema inspection, read-only queries and optional writes. This fork keeps those features and changes how you configure and install the server.

| Area | Original at `d75a277` | Inoke 1.0.0 |
| --- | --- | --- |
| SSH host verification | Set `PG_SSH_FINGERPRINT` explicitly | Supply the fingerprint or point to a verified `known_hosts` file with `SSH_KNOWN_HOSTS_PATH` |
| Connection settings | Uses `DATABASE_URL`, `PG_ALLOW_WRITE` and `PG_SSH_*` | Also accepts `DATABASE_URI`, `DATABASE_SSL`, `READ_ONLY` and selected `SSH_*` aliases |
| Configuration checks | Reads the original variable names | Rejects conflicting values for mapped settings and refuses to start if `SSH_ENABLED=true` lacks a host |
| SSH installation | `ssh2` is an optional dependency | `ssh2` is a regular dependency, so SSH works when optional packages are omitted |
| Windows testing | Entry-point tests assume Unix file URLs and symlink privileges | Uses platform-specific file URLs, tests Windows key paths and skips the symlink check if Windows denies permission |

**Migration example.** If your configuration uses `READ_ONLY=true`, its equivalent is `PG_ALLOW_WRITE=false`. Set just one of these variables. For SSH, the fork matches exact or hashed hostnames and checks the port. If several distinct keys match, use a verified fingerprint instead of the file.

See the [source comparison](https://github.com/manuel-84/pg-ssh-mcp/compare/d75a277...97b8b6d) for the full release changes, including the MCP SDK update and migration to Zod 4.

## Quick start

Install Node.js 22 or 24 with npm. Register a local `stdio` server in your MCP client and give it a name such as `postgres-dev`. The client starts this process for you.

```sh
npx -y @inoke/pg-ssh-mcp@1.0.0
```

If the client has separate fields, enter `npx` as the executable and pass `-y` and `@inoke/pg-ssh-mcp@1.0.0` as two arguments. Supply the connection settings below as environment variables.

## Example server configuration

This example shows a single server entry using the common `command`, `args` and `env` fields. The surrounding configuration and field names depend on your client. Replace the sample values locally and use your client’s secret store for the password when available.

```json
{
  "command": "npx",
  "args": [
    "-y",
    "@inoke/pg-ssh-mcp@1.0.0"
  ],
  "env": {
    "PG_HOST": "db.internal.example",
    "PG_PORT": "5432",
    "PG_DATABASE": "example",
    "PG_USER": "example_reader",
    "PG_PASSWORD": "<replace locally>",
    "PG_SSLMODE": "verify-full",
    "SSH_ENABLED": "true",
    "SSH_HOST": "jump.example.org",
    "SSH_PORT": "2222",
    "SSH_USER": "example",
    "SSH_PRIVATE_KEY_PATH": "/absolute/path/to/id_ed25519",
    "SSH_KNOWN_HOSTS_PATH": "/absolute/path/to/known_hosts",
    "READ_ONLY": "true"
  }
}
```

**Direct connection** — Omit all `SSH_*` entries and set `PG_HOST` and `PG_PORT` to an address reachable from the client machine.

**SSH tunnel** — Set `PG_HOST` and `PG_PORT` as seen from the SSH server. Use absolute file paths on the client machine. Windows paths can use forward slashes, for example `C:/Users/example/.ssh/id_ed25519`.

**Verify the connection** — Restart the server from your client. Call `query` with `{"sql":"SELECT current_database(), current_user"}` to confirm the database and role.

## Connection rules

- The database address is resolved from the SSH host. Use a dedicated database role with minimal privileges. Set READ_ONLY=false only when writes are intended. This allows writes through query as well as execute.
- Windows keys are opened through Node and parsed with ssh2. Restrict key access using Windows ACLs. No Unix permission mask is applied on Windows.
- Verify the host key independently before adding it. Use a single exact or hashed OpenSSH entry, including [host]:port for nonstandard ports. For multiple distinct keys, certificates or patterns use PG_SSH_FINGERPRINT with a verified SHA256 fingerprint instead of the file. Unknown hosts are never enrolled automatically.
- Remove SSH_STRICT_HOST_KEY=false and SSH_TRUST_ON_FIRST_USE=true. Both settings cause startup to fail.
- DATABASE_URI maps to DATABASE_URL. DATABASE_SSL=true selects verify-full and false selects disable. TLS parameters in a URI take priority. Disabling database TLS leaves the network segment from the SSH server to PostgreSQL unencrypted.
- The native PG_SSH_HOST, PG_SSH_PORT, PG_SSH_USER, PG_SSH_PRIVATE_KEY and PG_SSH_KNOWN_HOSTS variables also work. Choose one configuration style. Conflicting aliases are rejected.
- Use list_schemas, list_tables, describe_table and query to inspect data. See [security notes](SECURITY.md) and [upstream tool documentation](https://github.com/antonorlov/mcp-postgres-server/blob/d75a277/README.md).

## Optional local build

To run a checkout from source, use Node.js 22 or 24 and Git.

```sh
git clone https://github.com/manuel-84/pg-ssh-mcp.git
cd pg-ssh-mcp
npm ci
npm test
```

The `prepare` script compiles the server. To use this build, set the executable to `node` and pass the absolute path to `build/index.js` as the only argument. Keep the same environment variables.

## Development

Run npm run build after edits. Integration tests require PG_TEST_URL pointing to an isolated disposable PostgreSQL database. They create and drop test objects. Never use a production URL. Windows may skip the symbolic link test if the account lacks that privilege.

## Credits

This project is a fork of [Anton Orlov’s PostgreSQL MCP server](https://github.com/antonorlov/mcp-postgres-server/tree/d75a277) and retains the original [MIT license](LICENSE).

The upstream registry manifests and packaging scripts refer to the original project. Do not use them to publish this fork.
