# pg-ssh-mcp

A PostgreSQL MCP server for Kilo and other stdio clients, with an integrated single-hop SSH tunnel. The default mode is read-only. This fork of [Anton Orlov's server](https://github.com/antonorlov/mcp-postgres-server/tree/d75a277) adds OpenSSH host lookup, compatibility with common SSH MCP variables and Windows tests. The original MIT license is retained.

## Run with npm

Use Node.js 22 or 24. For a stdio client such as Kilo, use the following command array with the environment shown below.

```json
["npx", "-y", "@inoke/pg-ssh-mcp@1.0.0"]
```

## Install from source

Use Node.js 22 or 24 and Git. Keep optional dependencies enabled for SSH.

```sh
git clone https://github.com/manuel-84/pg-ssh-mcp.git
cd pg-ssh-mcp
npm ci
npm test
```

The prepare script builds the server. Point Kilo directly at Node and the compiled entry point. This avoids launching npx or a separate SSH process. Replace all example values locally. Keep credentials outside version control.

```json
{
  "mcp": {
    "postgres-dev": {
      "type": "local",
      "command": ["C:/Program Files/nodejs/node.exe", "C:/Tools/pg-ssh-mcp/build/index.js"],
      "environment": {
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
        "SSH_PRIVATE_KEY_PATH": "C:/Users/example/.ssh/id_ed25519",
        "SSH_KNOWN_HOSTS_PATH": "C:/Users/example/.ssh/known_hosts",
        "READ_ONLY": "true"
      },
      "enabled": true
    }
  }
}
```

## Connection rules

- The database address is resolved from the SSH host. Use a dedicated database role with minimal privileges. Set READ_ONLY=false only when writes are intended. This allows writes through query as well as execute.
- Windows keys are opened through Node and parsed with ssh2. Restrict key access using Windows ACLs. No Unix permission mask is applied on Windows.
- Verify the host key independently before adding it. Use a single exact or hashed OpenSSH entry, including [host]:port for nonstandard ports. For multiple distinct keys, certificates or patterns use PG_SSH_FINGERPRINT with a verified SHA256 fingerprint instead of the file. Unknown hosts are never enrolled automatically.
- Remove SSH_STRICT_HOST_KEY=false and SSH_TRUST_ON_FIRST_USE=true. Both settings cause startup to fail.
- DATABASE_URI maps to DATABASE_URL. DATABASE_SSL=true selects verify-full and false selects disable. TLS parameters in a URI take priority. Disabling database TLS leaves the network segment from the SSH server to PostgreSQL unencrypted.
- The native PG_SSH_HOST, PG_SSH_PORT, PG_SSH_USER, PG_SSH_PRIVATE_KEY and PG_SSH_KNOWN_HOSTS variables also work. Choose one configuration style. Conflicting aliases are rejected.
- Use list_schemas, list_tables, describe_table and query to inspect data. See [security notes](SECURITY.md) and [upstream tool documentation](https://github.com/antonorlov/mcp-postgres-server/blob/d75a277/README.md).

## Development

Run npm run build after edits. Integration tests require PG_TEST_URL pointing to an isolated disposable PostgreSQL database. They create and drop test objects. Never use a production URL. Windows may skip the symbolic link test if the account lacks that privilege.

The upstream registry manifests and packaging scripts refer to the original project. Do not use them to publish this fork.
