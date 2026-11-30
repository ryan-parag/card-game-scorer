import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { apnsConfigDiagnostics, providerToken, resetProviderToken } from './apns';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

const setEnv = (key: string) => {
  process.env.APNS_KEY_ID = ' ABCDE12345\n';
  process.env.APNS_TEAM_ID = '"GSFQT4932F"';
  process.env.APNS_BUNDLE_ID = 'com.ryanparag.scorekeeper';
  process.env.APNS_PRIVATE_KEY = key;
  resetProviderToken();
};

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());

describe('APNs provider token', () => {
  afterEach(resetProviderToken);

  it.each([
    ['real newlines', pem],
    ['literal \\n', pem.trim().replace(/\n/g, '\\n')],
    ['squashed onto one line', pem.replace(/\n/g, ' ')],
    ['no line breaks at all', pem.replace(/\n/g, '')],
  ])('accepts a .p8 pasted with %s', (_, key) => {
    setEnv(key);
    expect(apnsConfigDiagnostics()).toMatchObject({
      keyIdLooksValid: true,
      teamIdLooksValid: true,
      privateKey: 'ok',
    });

    const [h, c, sig] = providerToken().split('.');
    expect(decode(h)).toEqual({ alg: 'ES256', kid: 'ABCDE12345' });
    expect(decode(c)).toMatchObject({ iss: 'GSFQT4932F' });
    const ok = verify(
      'sha256',
      Buffer.from(`${h}.${c}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(sig, 'base64url'),
    );
    expect(ok).toBe(true);
  });

  it('flags a malformed Key ID and an unparseable key', () => {
    setEnv('not a key');
    process.env.APNS_KEY_ID = 'abc';
    const diag = apnsConfigDiagnostics();
    expect(diag.keyIdLooksValid).toBe(false);
    expect(diag.privateKey).toMatch(/does not parse/);
  });
});
