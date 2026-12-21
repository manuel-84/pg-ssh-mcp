import { it, expect } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { knownHostPin, normalize } from '../src/compat.js';
import { loadConfig } from '../src/index.js';

const key = Buffer.concat([Buffer.from([0,0,0,11]), Buffer.from('ssh-ed25519'), Buffer.from([0,0,0,32]), Buffer.alloc(32,42)]);
const entry = ' ssh-ed25519 ' + key.toString('base64');
const pin = 'SHA256:' + createHash('sha256').update(key).digest('base64').slice(0,43);
const target = '[jump.example]:2222';
it('matches only the requested port, including hashed OpenSSH records', () => {
  const hash = '|1|YWJj|' + createHmac('sha1','abc').update(target).digest('base64');
  for (const host of [target,hash]) {
    expect(knownHostPin(host+entry,'jump.example',2222)).toBe(pin);
    expect(() => knownHostPin(host+entry,'jump.example',22)).toThrow();
  }
  expect(knownHostPin('jump.example'+entry,'jump.example',22)).toBe(pin);
});
it('rejects invalid and revoked entries', () => {
  for (const line of ['@revoked '+target+entry,target+' ssh-ed25519 bogus',target])
    expect(() => knownHostPin(line,'jump.example',2222)).toThrow();
});
it('maps Windows keys, connection URI and explicit writes', () => {
  const path = 'C:/Test Folder/id_ed25519';
  const cfg = loadConfig(normalize({DATABASE_URI:'postgres://db/example',DATABASE_SSL:'false',
    SSH_ENABLED:'true', SSH_HOST:'jump.example', SSH_PORT:'2222', SSH_PRIVATE_KEY_PATH:path,
    SSH_FINGERPRINT:pin, READ_ONLY:'false'}));
  expect(cfg.ssh).toMatchObject({privateKeyPath:path, port:2222, fingerprint:pin});
  expect(cfg.connectionString).toBe('postgres://db/example');
  expect(cfg.readOnly).toBe(false);
  expect(loadConfig(normalize({})).readOnly).toBe(true);
});
it('rejects ambiguous destinations and permissions', () => {
  for (const env of [{SSH_ENABLED:'true'},{SSH_HOST:'jump'},{READ_ONLY:'no'},
    {READ_ONLY:'true',PG_ALLOW_WRITE:'true'}, {PG_SSH_HOST:'jump',SSH_ENABLED:'false'},
    {PG_SSH_HOST:'jump',SSH_TRUST_ON_FIRST_USE:'true'}, {DATABASE_URI:'one', DATABASE_URL:'two'}])
    expect(() => normalize(env)).toThrow();
});
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
it('reads a local known_hosts file and fails closed if missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-ssh-'));
  try {
    const file = join(dir, 'known_hosts');
    const config = { PG_SSH_HOST:'jump.example', PG_SSH_KNOWN_HOSTS:file };
    expect(() => normalize(config)).toThrow('Cannot read');
    writeFileSync(file, '# Example\r\njump.example'+entry);
    expect(normalize(config).PG_SSH_FINGERPRINT).toBe(pin);
    expect(() => normalize({...config,PG_SSH_FINGERPRINT:'other'})).toThrow();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
it('supports strict SSL and predictable flags', () => {
  expect(normalize({DATABASE_SSL:'true'}).PG_SSLMODE).toBe('verify-full');
  expect(normalize({SSH_ENABLED:'false'}).PG_SSH_HOST).toBeUndefined();
  expect(() => normalize({PG_SSH_HOST:'jump',SSH_STRICT_HOST_KEY:'false'})).toThrow();
  expect(() => knownHostPin('|1|'+entry,'jump',22)).toThrow();
});
