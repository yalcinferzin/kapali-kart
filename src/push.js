// Web Push: VAPID imzası (RFC 8292) ve içerik şifreleme (RFC 8291)
const enc = new TextEncoder(), S = crypto.subtle, EC = { name: 'ECDSA', namedCurve: 'P-256' };
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await S.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));

export async function newKeys() {
  const k = await S.generateKey(EC, true, ['sign', 'verify']);
  return { pub: b64(await S.exportKey('raw', k.publicKey)), jwk: await S.exportKey('jwk', k.privateKey) };
}
export async function encrypt(sub, text) {
  const ua = un64(sub.p256dh), eph = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await S.exportKey('raw', eph.publicKey));
  const pub = await S.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ikm = await hkdf(un64(sub.auth), new Uint8Array(await S.deriveBits({ name: 'ECDH', public: pub }, eph.privateKey, 256)), join(enc.encode('WebPush: info\0'), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await S.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), as, body);
}
export async function sendPush(sub, text, keys, origin) {
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const jwt = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: origin });
  const key = await S.importKey('jwk', keys.jwk, EC, false, ['sign']);
  const sig = b64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(jwt)));
  const r = await fetch(sub.endpoint, { method: 'POST', redirect: 'manual', body: await encrypt(sub, text), signal: AbortSignal.timeout(8000),
    headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '1800', Urgency: 'high', Authorization: `vapid t=${jwt}.${sig}, k=${keys.pub}` } });
  return r.status;
}
