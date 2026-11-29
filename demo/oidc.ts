// A miniature of the parts of OpenID Connect a client has to get right:
// signed ID tokens and the checks on them, PKCE on the code exchange, and
// keying accounts by issuer and subject. The example's code facets quote it
// and its figures run it.
//
// The hashing is real SHA-256 and the tokens are real JWS compact
// serialisations, but the RSA keys have 64-bit moduli so they fit on screen.
// Real keys are 2048 bits or more; nothing here is fit to protect anything.

// --- bytes and base64url ----------------------------------------------------

const utf8 = new TextEncoder();
const utf8d = new TextDecoder();
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Base64url without padding, the encoding every part of a JWT uses. */
export function b64url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? utf8.encode(input) : input;
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = [18, 12, 6, 0].map((s) => B64[(n >> s) & 63]);
    out += chars.slice(0, Math.min(4, bytes.length - i + 1)).join("");
  }
  return out;
}

export function b64urlBytes(s: string): Uint8Array | null {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of s) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
  }
  return new Uint8Array(out);
}

export const b64urlText = (s: string) => {
  const bytes = b64urlBytes(s);
  return bytes ? utf8d.decode(bytes) : null;
};

// --- SHA-256 ----------------------------------------------------------------

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256 of some bytes or a string's UTF-8, as 32 bytes. */
export function sha256(input: Uint8Array | string): Uint8Array {
  const msg = typeof input === "string" ? utf8.encode(input) : input;
  const len = msg.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(msg);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(len / 0x20000000));
  view.setUint32(padded.length - 4, (len << 3) >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      [hh, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0];
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => (h[i] = (h[i] + v) >>> 0));
  }
  const out = new Uint8Array(32);
  h.forEach((v, i) => new DataView(out.buffer).setUint32(i * 4, v));
  return out;
}

// --- PKCE and token hashes ------------------------------------------------

/**
 * The PKCE `code_challenge` for a verifier with method `S256`: the base64url
 * of the verifier's SHA-256. The client sends the challenge on the way out
 * and the verifier with the code, so only whoever started the flow can
 * finish it.
 */
export const pkceChallenge = (verifier: string) => b64url(sha256(verifier));

/** `at_hash`: the left half of the access token's SHA-256, base64url. */
export const atHash = (accessToken: string) => b64url(sha256(accessToken).slice(0, 16));

// --- toy RSA keys ---------------------------------------------------------

const modPow = (b: bigint, e: bigint, m: bigint) => {
  let r = 1n;
  b %= m;
  for (; e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
  }
  return r;
};
const modInverse = (a: bigint, m: bigint) => {
  let [r0, r1, s0, s1] = [m, a % m, 0n, 1n];
  while (r1) {
    const q = r0 / r1;
    [r0, r1, s0, s1] = [r1, r0 - q * r1, s1, s0 - q * s1];
  }
  return ((s0 % m) + m) % m;
};
const toBytes = (n: bigint) => {
  const out: number[] = [];
  for (; n > 0n; n >>= 8n) out.unshift(Number(n & 255n));
  return new Uint8Array(out);
};
const toBig = (bytes: Uint8Array) => bytes.reduce((n, b) => (n << 8n) | BigInt(b), 0n);

/** A public key as a provider publishes it in its JWKS. */
export interface Jwk {
  kty: "RSA";
  kid: string;
  use: "sig";
  alg: "RS256";
  n: string;
  e: string;
}

export interface KeyPair {
  kid: string;
  n: bigint;
  d: bigint;
  public: Jwk;
}

function keyPair(kid: string, p: bigint, q: bigint): KeyPair {
  const n = p * q;
  const e = 65537n;
  return { kid, n, d: modInverse(e, (p - 1n) * (q - 1n)), public: { kty: "RSA", kid, use: "sig", alg: "RS256", n: b64url(toBytes(n)), e: b64url(toBytes(e)) } };
}

/** The provider's signing key, the one it rotates to, and one an attacker made. */
export const KEYS = {
  current: keyPair("2026-11", 4294967291n, 4294967279n),
  next: keyPair("2027-02", 4294967231n, 4294967197n),
  attacker: keyPair("2026-11", 4294967189n, 4294967161n),
};

const digestFor = (input: string, n: bigint) => toBig(sha256(input)) % n;

// --- JWTs -----------------------------------------------------------------

export type Claims = Record<string, string | number | boolean | string[]>;
export interface JoseHeader {
  alg: string;
  typ?: string;
  kid?: string;
}

/** A JWS compact serialisation: header, payload and signature, each base64url. */
export function signJwt(header: JoseHeader, claims: Claims, key: KeyPair | null): string {
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  if (!key || header.alg === "none") return `${input}.`;
  return `${input}.${b64url(toBytes(modPow(digestFor(input, key.n), key.d, key.n)))}`;
}

export interface DecodedJwt {
  header: JoseHeader;
  claims: Claims;
  input: string;
  signature: string;
}

export function decodeJwt(token: string): DecodedJwt | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(b64urlText(parts[0]) ?? "");
    const claims = JSON.parse(b64urlText(parts[1]) ?? "");
    return { header, claims, input: `${parts[0]}.${parts[1]}`, signature: parts[2] };
  } catch {
    return null;
  }
}

function verifyRs256(jwt: DecodedJwt, jwk: Jwk): boolean {
  const n = toBig(b64urlBytes(jwk.n) ?? new Uint8Array());
  const e = toBig(b64urlBytes(jwk.e) ?? new Uint8Array());
  const sig = b64urlBytes(jwt.signature);
  if (!sig || !sig.length || n === 0n) return false;
  return modPow(toBig(sig), e, n) === digestFor(jwt.input, n);
}

// --- validating an ID token -----------------------------------------------

export interface Expect {
  issuer: string;
  clientId: string;
  nonce: string;
  /** Seconds since the epoch. */
  now: number;
  /** The keys from the provider's `jwks_uri`. */
  jwks: Jwk[];
  /** Algorithms this client accepts, set by the client and never by the token. */
  algs: string[];
  skew?: number;
}

export type CheckName = "format" | "alg" | "kid" | "signature" | "iss" | "aud" | "azp" | "exp" | "iat" | "nonce";
export interface Check {
  name: CheckName;
  ok: boolean;
  detail: string;
}

/**
 * The checks OIDC Core §3.1.3.7 asks of a client before it trusts an ID
 * token, in order, stopping at the first that fails. The algorithm comes from
 * the client's own list, the key from the provider's JWKS by `kid`, and only
 * after the signature holds are the claims worth reading.
 */
export function validateIdToken(token: string, x: Expect): Check[] {
  const out: Check[] = [];
  const pass = (name: CheckName, ok: boolean, detail: string) => (out.push({ name, ok, detail }), ok);
  const jwt = decodeJwt(token);
  if (!pass("format", !!jwt, jwt ? "three base64url parts, JSON inside" : "not a JWS compact serialisation")) return out;
  const { header, claims } = jwt!;
  if (!pass("alg", x.algs.includes(header.alg), `header says ${header.alg}; client accepts ${x.algs.join(", ")}`)) return out;
  const jwk = x.jwks.find((k) => k.kid === header.kid);
  if (!pass("kid", !!jwk, jwk ? `key ${header.kid} is in the JWKS` : `no key ${header.kid ?? "(none)"} in the JWKS`)) return out;
  if (!pass("signature", verifyRs256(jwt!, jwk!), "checked against the JWKS public key")) return out;
  if (!pass("iss", claims.iss === x.issuer, `iss ${claims.iss}`)) return out;
  const aud = Array.isArray(claims.aud) ? claims.aud : [String(claims.aud)];
  if (!pass("aud", aud.includes(x.clientId), `aud ${aud.join(", ")}`)) return out;
  if (aud.length > 1 && !pass("azp", claims.azp === x.clientId, `azp ${claims.azp ?? "missing"}`)) return out;
  const skew = x.skew ?? 60;
  const exp = Number(claims.exp);
  if (!pass("exp", exp + skew > x.now, exp + skew > x.now ? `expires in ${exp - x.now}s` : `expired ${x.now - exp}s ago`)) return out;
  if (!pass("iat", Number(claims.iat) <= x.now + skew, `issued ${x.now - Number(claims.iat)}s ago`)) return out;
  pass("nonce", claims.nonce === x.nonce, claims.nonce === x.nonce ? "matches the one this browser sent" : `nonce ${claims.nonce ?? "missing"}`);
  return out;
}

// --- the token endpoint ---------------------------------------------------

/** What the provider remembers about a code it issued. */
export interface IssuedCode {
  code: string;
  clientId: string;
  redirectUri: string;
  challenge?: string;
  used: boolean;
}

export interface TokenRequest {
  code: string;
  clientId: string;
  redirectUri: string;
  verifier?: string;
}

/**
 * The token endpoint's checks on an authorization code. A code is good once,
 * for the client and redirect it was issued to, and if it was issued with a
 * PKCE challenge, only together with the verifier that hashes to it. A
 * verifier sent for a code that had no challenge is refused too, so an
 * attacker can't strip the challenge from the request and skip the check.
 */
export function redeemCode(issued: IssuedCode | undefined, req: TokenRequest): { ok: true } | { ok: false; error: string; why: string } {
  if (!issued || issued.code !== req.code) return { ok: false, error: "invalid_grant", why: "no such code" };
  if (issued.used) return { ok: false, error: "invalid_grant", why: "code already used" };
  if (issued.clientId !== req.clientId) return { ok: false, error: "invalid_grant", why: "code was issued to another client" };
  if (issued.redirectUri !== req.redirectUri) return { ok: false, error: "invalid_grant", why: "redirect_uri differs from the request" };
  if (issued.challenge) {
    if (!req.verifier) return { ok: false, error: "invalid_grant", why: "code_verifier missing" };
    if (pkceChallenge(req.verifier) !== issued.challenge) return { ok: false, error: "invalid_grant", why: "code_verifier doesn't match the challenge" };
  } else if (req.verifier) {
    return { ok: false, error: "invalid_grant", why: "code_verifier sent for a code issued without a challenge" };
  }
  issued.used = true;
  return { ok: true };
}

// --- accounts -------------------------------------------------------------

export interface Account {
  id: number;
  name: string;
  /** Every (iss, sub) that has signed in to this account. */
  logins: string[];
  email: string;
}

export type KeyBy = "email" | "sub";

/**
 * Finds or creates the local account for a sign-in. Keyed by `sub`, the
 * account is the one this issuer's subject signed in to before. Keyed by
 * email, it's whichever account has that address, whoever the provider says
 * the person is.
 */
export function linkAccount(accounts: Account[], claims: { iss: string; sub: string; email: string; name: string }, keyBy: KeyBy): { account: Account; created: boolean } {
  const login = `${claims.iss}#${claims.sub}`;
  const found = keyBy === "sub" ? accounts.find((a) => a.logins.includes(login)) : accounts.find((a) => a.email === claims.email);
  if (found) {
    if (!found.logins.includes(login)) found.logins.push(login);
    found.email = claims.email;
    return { account: found, created: false };
  }
  const account = { id: accounts.length + 1, name: claims.name, logins: [login], email: claims.email };
  accounts.push(account);
  return { account, created: true };
}
