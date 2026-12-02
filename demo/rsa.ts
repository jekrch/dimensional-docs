// A miniature of RSA: key generation, locking and unlocking, signing, the
// shared-prime attack and the classical half of Shor's algorithm. The RSA
// example's code facets quote it and its figures run it.
//
// The arithmetic is the real thing, done with BigInt, but the primes are a
// few digits long so every number fits on screen. Real keys use primes of
// about 300 digits, random padding and constant-time code; nothing here is fit
// to protect anything.

/** b to the power e, keeping only the remainder after dividing by m. */
export function modPow(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n;
  b %= m;
  for (; e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
  }
  return r;
}

/** Euclid's algorithm: the largest number that divides both a and b. */
export function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

/**
 * The number d with (a × d) mod m = 1, found with the extended Euclidean
 * algorithm, or null when a and m share a factor and there is none.
 */
export function modInverse(a: bigint, m: bigint): bigint | null {
  let [r0, r1, s0, s1] = [m, a % m, 0n, 1n];
  while (r1) {
    const q = r0 / r1;
    [r0, r1, s0, s1] = [r1, r0 - q * r1, s1, s0 - q * s1];
  }
  return r0 === 1n ? ((s0 % m) + m) % m : null;
}

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}

export interface KeyPair {
  p: bigint;
  q: bigint;
  /** The modulus, p × q: public. */
  n: bigint;
  /** (p − 1)(q − 1): how many numbers below n share no factor with it. Secret. */
  phi: bigint;
  /** The public exponent. */
  e: bigint;
  /** The private exponent, the inverse of e mod phi. */
  d: bigint;
}

/**
 * Builds a key pair from two primes and a public exponent. Real
 * implementations pick the primes at random and throw them away afterward,
 * since anyone who learns them can repeat this and get d.
 */
export function keyPair(p: bigint, q: bigint, e: bigint): KeyPair | { error: string } {
  if (p === q) return { error: "p and q must be different primes" };
  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  if (e >= phi) return { error: `e must be smaller than φ(n) = ${phi}` };
  const d = modInverse(e, phi);
  if (d === null) return { error: `e = ${e} shares a factor with φ(n) = ${phi}, so it has no inverse` };
  return { p, q, n, phi, e, d };
}

/** Locking: m to the power e, mod n. Anyone with the public key can do it. */
export const encrypt = (m: bigint, key: Pick<KeyPair, "n" | "e">) => modPow(m, key.e, key.n);

/** Unlocking: c to the power d, mod n. Only the holder of d can. */
export const decrypt = (c: bigint, key: Pick<KeyPair, "n" | "d">) => modPow(c, key.d, key.n);

/** Signing runs the lock backwards: the digest to the power d. */
export const sign = (digest: bigint, key: Pick<KeyPair, "n" | "d">) => modPow(digest, key.d, key.n);

/** Anyone checks a signature with the public key and compares digests. */
export const verify = (digest: bigint, signature: bigint, key: Pick<KeyPair, "n" | "e">) => modPow(signature, key.e, key.n) === digest % key.n;

/**
 * Two moduli that share a prime factor give both keys away. Factoring either
 * one alone is the hard problem; their greatest common divisor takes
 * Euclid's algorithm a few steps, and it is the shared prime.
 */
export function sharedPrime(n1: bigint, n2: bigint): { p: bigint; q1: bigint; q2: bigint } | null {
  const p = gcd(n1, n2);
  if (p === 1n || p === n1 || p === n2) return null;
  return { p, q1: n1 / p, q2: n2 / p };
}

/**
 * The classical half of Shor's algorithm. A quantum computer's only job is
 * to find r, the period of a^x mod n; here a loop finds it by counting,
 * which takes time that grows with n itself and is hopeless at real sizes.
 * Given r, two gcds usually split n.
 */
export function shorClassical(n: bigint, a: bigint): { powers: bigint[]; r: number; factors: [bigint, bigint] | null; why: string } {
  const shared = gcd(a, n);
  if (shared !== 1n) return { powers: [], r: 0, factors: [shared, n / shared], why: `a shares the factor ${shared} with n by luck` };
  const powers: bigint[] = [1n];
  for (;;) {
    const v = (powers[powers.length - 1] * a) % n;
    if (v === 1n) break;
    powers.push(v);
  }
  const r = powers.length;
  if (r % 2) return { powers, r, factors: null, why: `the period ${r} is odd; try another a` };
  const half = modPow(a, BigInt(r / 2), n);
  if (half === n - 1n) return { powers, r, factors: null, why: `a^(r/2) is −1 mod n, which gives only trivial factors; try another a` };
  return { powers, r, factors: [gcd(half - 1n, n), gcd(half + 1n, n)], why: `gcd(${half} − 1, ${n}) and gcd(${half} + 1, ${n})` };
}
