import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

type Env = Record<string, string | undefined>;

function matches(pattern: string, target: string): boolean {
  if (!pattern.startsWith('|1|')) return pattern.toLowerCase() === target;
  const [, , salt, mac] = pattern.split('|');
  return !!salt && !!mac && createHmac('sha1', Buffer.from(salt, 'base64')).update(target).digest('base64') === mac;
}

// Accept one unambiguous OpenSSH key. Never auto-enrol a new host.
export function knownHostPin(contents: string, host: string, port: number): string {
  const name = host.toLowerCase();
  const target = port === 22 ? name : '[' + name + ']:' + port;
  const pins = new Set<string>();
  for (const line of contents.split(/\r?\n/)) {
    const fields = line.trim().split(/\s+/);
    if (fields[0].startsWith('#')) continue;
    const marker = fields[0].startsWith('@') ? fields.shift() : undefined;
    const [names, type, key] = fields;
    if (!names?.split(',').some(n => matches(n, target))) continue;
    if (marker || names.includes('!') || !type || !key) throw Error('Unsupported or revoked known_hosts entry');
    const blob = Buffer.from(key, 'base64');
    if (blob.length < 5 || blob.readUInt32BE() !== type.length || blob.subarray(4,4+type.length).toString() !== type)
      throw Error('Invalid known_hosts key');
    pins.add('SHA256:' + createHash('sha256').update(blob).digest('base64').replace(/=+$/, ''));
  }
  if (pins.size !== 1) throw Error('Expected one known_hosts key for this host and port. Set PG_SSH_FINGERPRINT explicitly.');
  return [...pins][0];
}

export function normalize(input: Env): Env {
  const env = { ...input };
  function alias(name: string, value?: string) {
    if (value === undefined) return;
    if (env[name] !== undefined && env[name] !== value) throw Error('Conflicting configuration for ' + name);
    env[name] = value;
  }
  function flag(name: string): boolean {
    if (!['true','false'].includes(env[name]!)) throw Error('Expected true or false for ' + name);
    return env[name] === 'true';
  }
  alias('DATABASE_URL', env.DATABASE_URI);
  if (env.READ_ONLY !== undefined) alias('PG_ALLOW_WRITE', String(!flag('READ_ONLY')));
  if (env.DATABASE_SSL !== undefined) alias('PG_SSLMODE', flag('DATABASE_SSL') ? 'verify-full' : 'disable');
  if (env.SSH_ENABLED !== undefined && flag('SSH_ENABLED')) {
    for (const key of ['HOST','PORT','USER','PASSPHRASE','FINGERPRINT']) alias('PG_SSH_' + key, env['SSH_' + key]);
    alias('PG_SSH_PRIVATE_KEY', env.SSH_PRIVATE_KEY_PATH);
    if (!env.PG_SSH_HOST?.trim()) throw Error('SSH_ENABLED requires SSH_HOST');
  } else if (env.SSH_ENABLED === 'false' && env.PG_SSH_HOST) {
    throw Error('SSH_ENABLED conflicts with PG_SSH_HOST');
  } else if (env.SSH_ENABLED === undefined && env.SSH_HOST && !env.PG_SSH_HOST) {
    throw Error('Set SSH_ENABLED=true to use SSH_HOST');
  }
  if (env.PG_SSH_HOST) {
    if (env.SSH_STRICT_HOST_KEY === 'false' || env.SSH_TRUST_ON_FIRST_USE === 'true')
      throw Error('Remove insecure SSH overrides and configure a verified host key');
    const file = env.PG_SSH_KNOWN_HOSTS ?? env.SSH_KNOWN_HOSTS_PATH;
    if (file) {
      let contents: string;
      try { contents = readFileSync(file, 'utf8'); } catch { throw Error('Cannot read known_hosts'); }
      alias('PG_SSH_FINGERPRINT', knownHostPin(contents, env.PG_SSH_HOST, Number(env.PG_SSH_PORT ?? 22)));
    }
  }
  return env;
}
