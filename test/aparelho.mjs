// Um "celular com Face ID" de mentira, para testar o login de verdade no servidor
import { generateKeyPairSync, createSign, createHash, randomBytes } from 'node:crypto';
const b = x => Buffer.from(x).toString('base64url'), sha = x => createHash('sha256').update(x).digest();
const cb = v => { // CBOR mínimo
  const h = (t, n) => n < 24 ? Buffer.from([t << 5 | n]) : n < 256 ? Buffer.from([t << 5 | 24, n]) : Buffer.from([t << 5 | 25, n >> 8, n & 255]);
  if (typeof v === 'number') return v >= 0 ? h(0, v) : h(1, -1 - v); if (Buffer.isBuffer(v)) return Buffer.concat([h(2, v.length), v]); if (typeof v === 'string') return Buffer.concat([h(3, v.length), Buffer.from(v)]);
  return Buffer.concat([h(5, v.size), ...[...v].flatMap(([k, x]) => [cb(k), cb(x)])]);
};
export function aparelho(origin) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), j = publicKey.export({ format: 'jwk' }), id = randomBytes(32), rp = new URL(origin).hostname; let uh, n = 0;
  const cd = (type, challenge, o = origin) => Buffer.from(JSON.stringify({ type, challenge, origin: o, crossOrigin: false })), cnt = () => { const x = Buffer.alloc(4); x.writeUInt32BE(++n); return x; };
  return {
    cria(o) { uh = o.user.id; const cose = cb(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(j.x, 'base64url')], [-3, Buffer.from(j.y, 'base64url')]])), ad = Buffer.concat([sha(rp), Buffer.from([0x45]), cnt(), Buffer.alloc(16), Buffer.from([0, 32]), id, cose]); return { id: b(id), rawId: b(id), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b(cd('webauthn.create', o.challenge)), attestationObject: b(cb(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', ad]]))), transports: ['internal'] } }; },
    usa(o, { origem, rosto = true, dono } = {}) { const ad = Buffer.concat([sha(rp), Buffer.from([rosto ? 5 : 1]), cnt()]), c = cd('webauthn.get', o.challenge, origem); return { id: b(id), rawId: b(id), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b(c), authenticatorData: b(ad), signature: b(createSign('sha256').update(Buffer.concat([ad, sha(c)])).sign(privateKey)), userHandle: dono || uh } }; },
  };
}
