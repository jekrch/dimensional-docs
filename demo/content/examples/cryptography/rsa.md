---
dimensional: 0.5
layers:
  - name: Overview
    holds: what RSA does and why it holds up, in plain words
  - name: Mathematics
    holds: the arithmetic behind each step, worked with numbers small enough to check by hand, and what it costs at real sizes
  - name: Attacks
    holds: how each piece has failed or been claimed broken in practice, who did it and what it took
budgets: [60, 450]
---

# RSA encryption

Example · Layers: overview · mathematics · attacks

RSA locks messages only one person can open and signs them so anyone can check, with no shared secret. Published in 1977, it still guards much of the web. Its safety rests on one bet: nobody can quickly split a huge number into the two primes that made it. In 2026, AI research put that bet in the news.

## A public key locks and only its private key unlocks

Before the 1970s, people writing in secret had to agree on a key in person or by courier. RSA splits the key in two. You publish one half, the public key[^public], and anyone can use it to lock a message for you. The other half, the private key, stays with you and is the only thing that opens it.

<details>
<summary>Mathematics</summary>

> <br>
>
> Whitfield Diffie and Martin Hellman described public-key cryptography in 1976, along with a way for two parties to agree on a shared key in public, but they had no function that could lock with one key and unlock with another. Ron Rivest, Adi Shamir and Leonard Adleman, at MIT, found one in April 1977. What was needed was a trapdoor one-way function: one that anyone can compute, that nobody can invert in any reasonable time, except someone holding an extra piece of information, the trapdoor.
>
> RSA's function is f(m) = m^e mod n. Computing it takes a few thousand multiplications even at 2048 bits. Inverting it means taking an e-th root mod n, which is believed to be as hard as factoring n, though nobody has proved the two are equivalent. The trapdoor is a second exponent, d, that undoes e, and working out d requires n's prime factors (§3).
>
> GCHQ, the British signals intelligence agency, had the idea first. James Ellis proposed "non-secret encryption" there in 1970, and Clifford Cocks, a recent mathematics graduate, found what is essentially RSA in 1973. The work stayed classified until 1997. MIT patented RSA in the US in 1983, and the patent ran until September 2000, after which anyone could use it without a license.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> The public key has to belong to the person you think it does. An attacker who can swap in their own public key, between you and a site you're visiting, can read everything you lock and lock it again with the real key on the way through. This is a man-in-the-middle attack, and RSA by itself does nothing about it.
>
> The web's answer is certificates. A certificate authority signs a statement that binds a public key to a domain name, and browsers trust a few dozen such authorities to sign honestly. The arrangement is only as strong as the weakest of them. In 2011 an intruder at DigiNotar, a Dutch authority, issued a certificate for google.com that was used to intercept the email of around 300,000 people in Iran. Browsers stopped trusting DigiNotar, and the company was bankrupt within weeks.
>
> <br>

</details>

## Multiplying two primes is easy, and undoing it isn't

Multiply two primes[^prime] hundreds of digits long, and a laptop has the answer in a blink. Given only the product, finding the primes would take any known method on ordinary computers far longer than the age of the universe at today's key size, 2048 bits[^bits]. An RSA public key contains the product. The private key comes from the primes.

<!-- dd:figure rsa-records -->
RSA Laboratories published a list of numbers, each the product of two primes, in 1991 and offered prizes for factoring them. Each dot is one that fell, placed by its size in bits and the year. The largest so far is 896 bits, factored in September 2026. Nobody has come near 2048 bits. Pick a dot to read how it was done.
<!-- /dd:figure -->

<details>
<summary>Mathematics</summary>

> <br>
>
> The obvious method, trial division, tries every possible factor up to the square root of n. For a 2048-bit n that is around 2^1024 candidates. Faster methods exploit structure in the numbers. The fastest known for numbers this size is the general number field sieve (GNFS), from the early 1990s, whose running time grows roughly as
>
> ```text
> exp( (64/9)^(1/3) · (ln n)^(1/3) · (ln ln n)^(2/3) )
> ```
>
> That growth is called subexponential: far slower than multiplying, far faster than trial division. Each added bit of key costs less than double the work, which is why keys have grown, from 512 bits in the 1990s to 2048 today, to stay ahead of faster computers.
>
> Putting key sizes into the formula, and ignoring the constant factors it leaves out, gives a rough sense of scale. NIST, the US standards agency, rates each size by the symmetric key length it is about as hard to break as.
>
> | Key size | Work compared with the 896-bit record | Security NIST assigns |
> |---|---|---|
> | 768 bits | about 1/40 | none |
> | 1024 bits | about 30 times | 80 bits |
> | 2048 bits | about 35 billion times | 112 bits |
> | 3072 bits | about 10^17 times | 128 bits |
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> The RSA Factoring Challenge ran from 1991 to 2007 with cash prizes, up to $200,000 for the 617-digit RSA-2048, and people kept going after the prizes were withdrawn. RSA-129 had appeared in Martin Gardner's Scientific American column in August 1977, with an estimate that factoring it would take 40 quadrillion years. It fell in April 1994 to about 600 volunteers sieving over the internet for eight months.
>
> RSA-155, at 512 bits, fell in 1999, while 512-bit keys were still common. The weakness outlived the record. In 2015 the FREAK attack showed that many servers would still accept 512-bit "export-grade" keys, left over from 1990s US export rules, and its authors factored one in about seven and a half hours on rented cloud servers for about $100. RSA-768 fell in December 2009, and RSA-250 (829 bits) in February 2020, after about 2,700 processor-core-years.
>
> Then came two records sixteen days apart in September 2026, both built with AI coding agents (§7). As of November 2026, 26 of the 54 challenge numbers are factored. RSA-2048 is not among them.
>
> <br>

</details>

## The keys come from two secret primes

To make a key pair, a computer picks two random primes, each about 300 digits long, and multiplies them. The product and a small fixed number form the public key. The private key is a number worked out from the two primes. Anyone who learns a prime can redo that work, so the primes must be random and secret.

<details>
<summary>Mathematics</summary>

> <br>
>
> The whole recipe, with primes small enough to check by hand:
>
> 1. Pick primes p = 61 and q = 53.
> 2. Multiply them: n = 3233. This is the modulus, and its length in bits is the key size.
> 3. Compute φ(n) = (p − 1)(q − 1) = 3120, the count of numbers below n that share no factor with it. Computing φ(n) takes p and q, and this is the trapdoor.
> 4. Pick a public exponent e that shares no factor with φ(n), here 17. Real keys almost always use 65,537, a prime with only two 1 bits, which makes locking fast.
> 5. Find d with e × d leaving remainder 1 when divided by φ(n), using the extended Euclidean algorithm: d = 2753, since 17 × 2753 = 46,801 = 15 × 3120 + 1.
>
> The public key is (n, e) = (3233, 17), and the private key is d = 2753. The standards (PKCS #1 and FIPS 186-5) use λ(n) = lcm(p − 1, q − 1) in place of φ(n), which gives a smaller d, 413 here, that works the same way. Private key files also keep p, q and a few values derived from them, so that unlocking can work mod p and mod q separately and recombine the halves with the Chinese remainder theorem, about four times faster.
>
> At real size, p and q are random 1024-bit numbers tested with the Miller–Rabin primality test. Primes that size are common, about one in every 710 numbers, so a computer finds one in a fraction of a second.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Most real breaks of RSA keys have come from badly chosen primes.
>
> Shared primes. In 2012 two teams collected millions of public keys from the internet and computed the greatest common divisor of every pair, which takes no factoring at all. Nadia Heninger, Zakir Durumeric, Eric Wustrow and J. Alex Halderman recovered the private keys of 0.50% of the TLS hosts and 0.03% of the SSH hosts they scanned, and Arjen Lenstra's team found a similar share. The keys came mostly from routers, firewalls and other devices without screens that made their keys at first boot, before their random number generators had gathered anything unpredictable. Devices of the same model often picked the same first prime and different second ones.
>
> <!-- dd:figure rsa-shared-prime -->
> Eight routers each publish a public key. With good random numbers no two share a prime, and comparing every pair reveals nothing. With weak randomness at first boot, the routers that picked the same first prime are split by one greatest-common-divisor step each, and their private keys follow.
> <!-- /dd:figure -->
>
> Structured primes. In 2017 researchers at Masaryk University found that a key-generation library in Infineon security chips made primes with a hidden pattern (ROCA, CVE-2017-15361). The pattern made a 1024-bit key factorable in about 100 processor-days and a 2048-bit one in about 140 processor-years. The chips were in smart cards, laptops' security modules and about 750,000 Estonian national ID cards.
>
> Primes too close together. If p and q share their leading digits, a method Pierre de Fermat described in 1643 factors n almost at once. In 2022 Hanno Böck found printers from Canon and Fujifilm, built on a Rambus library, that made such keys.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/rsa.ts#keyPair -->
> ```ts
> /**
>  * Builds a key pair from two primes and a public exponent. Real
>  * implementations pick the primes at random and throw them away afterward,
>  * since anyone who learns them can repeat this and get d.
>  */
> export function keyPair(p: bigint, q: bigint, e: bigint): KeyPair | { error: string } {
>   if (p === q) return { error: "p and q must be different primes" };
>   const n = p * q;
>   const phi = (p - 1n) * (q - 1n);
>   if (e >= phi) return { error: `e must be smaller than φ(n) = ${phi}` };
>   const d = modInverse(e, phi);
>   if (d === null) return { error: `e = ${e} shares a factor with φ(n) = ${phi}, so it has no inverse` };
>   return { p, q, n, phi, e, d };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Locking a message means raising a number to a power

A message first becomes a number smaller than the public product. Locking raises that number to the public exponent and keeps only the remainder after dividing by the product, the way a clock wraps past twelve[^mod]. Unlocking does the same with the private exponent, and the original number comes back. Without it, nobody knows how to undo the scramble.

<!-- dd:figure rsa-toy -->
A working RSA key built from two primes you choose. With p = 61, q = 53 and e = 17, the public key is n = 3233. Locking the message 65 gives 2790, and unlocking 2790 gives 65 again. Switch to signing to run the same key backwards, or try e = 3 with a small message to see why real RSA pads every message first.
<!-- /dd:figure -->

<details>
<summary>Mathematics</summary>

> <br>
>
> Locking is c = m^e mod n and unlocking is m = c^d mod n. In the example, 65^17 mod 3233 = 2790 and 2790^2753 mod 3233 = 65.
>
> It works because e × d = 1 + k·φ(n) for some whole number k, so c^d = m^(ed) = m · (m^φ(n))^k. Euler's theorem says m^φ(n) mod n = 1 whenever m shares no factor with n, which leaves m. A short argument with the Chinese remainder theorem covers the rare m that do share a factor.
>
> Nobody computes 2790^2753 in full. Square-and-multiply walks through the exponent's bits, squaring at every bit and also multiplying where the bit is 1, and reduces mod n each time, so no intermediate number is ever bigger than n². A 2048-bit exponent takes about 3,000 multiplications. Because e = 65,537 has 17 bits, locking and checking signatures are fast. Unlocking and signing use a full-size d and are tens of times slower.
>
> RSA is slow next to symmetric ciphers such as AES, and it can only lock a number smaller than n. So it is used for hybrid encryption: RSA locks a random 256-bit AES key, and AES locks the message.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> The bare formula, called textbook RSA, is unsafe as it stands.
>
> - It is deterministic: the same message always locks to the same number. An eavesdropper who guesses the message is "yes" or "no" can lock both with the public key and compare.
> - It is malleable: multiplying c by 2^e mod n gives a valid lock of 2m, so an attacker can change a message without reading it.
> - With e = 3 and a short message, m^3 may never reach n, so c is simply m^3 and an ordinary cube root reads it. The figure above shows this with small numbers.
>
> Padding fixes all three by wrapping each message in random bytes with a fixed structure before locking. The first standard scheme, PKCS #1 v1.5 from 1993, leaked through error messages. In 1998 Daniel Bleichenbacher showed that a server which reveals whether a decrypted message had valid padding lets an attacker decrypt anything locked to it, with about a million queries. Servers patched their error messages, and the attack kept coming back in new forms: ROBOT in 2017 found it on servers at Facebook and PayPal among others, and the Marvin attack in 2023 found it through differences in timing.
>
> OAEP, a safer padding from 1994, became part of PKCS #1 version 2. TLS 1.3, finished in 2018, stopped using RSA to lock keys at all.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/rsa.ts#modPow -->
> ```ts
> /** b to the power e, keeping only the remainder after dividing by m. */
> export function modPow(b: bigint, e: bigint, m: bigint): bigint {
>   let r = 1n;
>   b %= m;
>   for (; e > 0n; e >>= 1n) {
>     if (e & 1n) r = (r * b) % m;
>     b = (b * b) % m;
>   }
>   return r;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Signing runs the same lock in reverse

Signing applies the private key to the message's fingerprint, its hash[^hash]. Anyone can undo it with the public key and compare fingerprints, which proves the key's owner signed this exact message. Most of RSA's work today is signing: the certificates behind the browser padlock, software updates, email.

<details>
<summary>Mathematics</summary>

> <br>
>
> A signature is s = pad(H(m))^d mod n, and checking it means computing s^e mod n and comparing the result with pad(H(m)). H is a hash function such as SHA-256, so a document of any length is signed in one operation. Two paddings are in use. PKCS #1 v1.5 signatures are deterministic and still the most common; a JWT signed with `RS256` uses them. PSS adds randomness and has a security proof, and TLS 1.3 requires it for the handshake signature.
>
> In a TLS 1.3 connection RSA appears only as a signature. The server signs a hash of the handshake with its certificate's key, proving it holds that key, and the two sides agree on session keys with elliptic-curve Diffie–Hellman, now often combined with ML-KEM (§9). That arrangement gives forward secrecy: a server key stolen later can't unlock recordings of past sessions, as it could when RSA locked each session key directly.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Signature checks fail when code is careless about padding. In 2006 Bleichenbacher showed that verifiers which read only the start of a padded signature, ignoring whatever followed the hash, could be fooled when e = 3 by a forged signature built with an ordinary cube root, no private key needed. Variants kept turning up, among them BERserk in Mozilla's NSS library in 2014.
>
> Signing can also leak the key. In 1997 Dan Boneh, Richard DeMillo and Richard Lipton showed that hardware faults during signing can expose the private key. With the Chinese remainder theorem shortcut (§3), a single signature that came out wrong in the mod-p half and right in the mod-q half gives away q through one greatest-common-divisor step. In 2015 Florian Weimer of Red Hat found TLS servers on the internet leaking their keys exactly this way, through faulty hardware and library bugs. Libraries now check each signature before sending it.
>
> <br>

</details>

## A big enough quantum computer would break it outright

In 1994 Peter Shor showed that a quantum computer[^quantum] could factor large numbers quickly, which would break RSA completely. No machine is close to big enough. Estimates of the size needed fell from a billion qubits in 2012 to under a million in 2025. In 2025, the best machines had 100 to 1,000 qubits reliable enough to count.

<!-- dd:figure rsa-qubits -->
Estimates of the physical qubits needed to factor a 2048-bit RSA key: about a billion in 2012, 20 million in 2019, under a million in 2025, and 22,593 of a different, unproven kind of qubit in a 2026 estimate from the company that builds them. Machines built so far have 100 to 1,000 qubits with usable error rates, according to Google in 2025.
<!-- /dd:figure -->

<details>
<summary>Mathematics</summary>

> <br>
>
> Shor's algorithm turns factoring into finding a period. Pick a number a below n that shares no factor with it, and list a^1, a^2, a^3 and so on, mod n. The list repeats, and its period r is the smallest r with a^r mod n = 1. If r is even and a^(r/2) isn't n − 1, then gcd(a^(r/2) − 1, n) and gcd(a^(r/2) + 1, n) are factors of n. For n = 15 and a = 7 the powers run 7, 4, 13, 1, so r = 4. Then 7^2 mod 15 = 4, and gcd(3, 15) = 3 and gcd(5, 15) = 5.
>
> <!-- dd:figure rsa-shor -->
> The powers of a mod n for small n, drawn as bars that repeat with period r, and the two greatest common divisors that split n once r is known. For n = 15 and a = 7 the bars repeat every 4 steps and give 3 × 5.
> <!-- /dd:figure -->
>
> Everything except finding r is ordinary arithmetic, and finding r on an ordinary computer is as hard as factoring. A quantum computer puts a register into a superposition of all exponents x at once, computes a^x mod n across all of them, and applies a quantum Fourier transform, which piles the probability onto multiples of 1/r. The cost grows roughly as the cube of the number of bits, against the subexponential cost of GNFS.
>
> The estimates are for error-corrected machines. Physical qubits fail often, so many of them together encode one stable logical qubit. Gidney's 2025 estimate assumes one error in a thousand operations and a microsecond per round of error correction, the same hardware assumptions as his 2019 estimate with Martin Ekerå. The twentyfold drop between them came from cheaper arithmetic circuits and denser error correction.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Shor's algorithm has only run on tiny numbers. IBM factored 15 on a 7-qubit machine in 2001, and some later demonstrations on larger numbers used shortcuts that required knowing the answer in advance.
>
> Claims of more haven't held up. In December 2022 a group of Chinese researchers posted a paper claiming that 372 qubits could factor RSA-2048, by combining a classical method from Claus Schnorr with a quantum optimization routine. Scott Aaronson called it one of the most misleading quantum computing papers he had seen in 25 years. Nothing showed the method would scale, and Schnorr's own claim for it, in a 2021 preprint whose abstract ended "This destroys the RSA cryptosystem," had already failed when others tested it.
>
> The practical worry is "harvest now, decrypt later": traffic recorded today could be unlocked once a large machine exists, so the move away from RSA has to finish before any such machine does. NIST's transition plan, finalized in October 2026, deprecates RSA-2048 after 2030 and disallows RSA at any size after 2035.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/rsa.ts#shorClassical -->
> ```ts
> /**
>  * The classical half of Shor's algorithm. A quantum computer's only job is
>  * to find r, the period of a^x mod n; here a loop finds it by counting,
>  * which takes time that grows with n itself and is hopeless at real sizes.
>  * Given r, two gcds usually split n.
>  */
> export function shorClassical(n: bigint, a: bigint): { powers: bigint[]; r: number; factors: [bigint, bigint] | null; why: string } {
>   const shared = gcd(a, n);
>   if (shared !== 1n) return { powers: [], r: 0, factors: [shared, n / shared], why: `a shares the factor ${shared} with n by luck` };
>   const powers: bigint[] = [1n];
>   for (;;) {
>     const v = (powers[powers.length - 1] * a) % n;
>     if (v === 1n) break;
>     powers.push(v);
>   }
>   const r = powers.length;
>   if (r % 2) return { powers, r, factors: null, why: `the period ${r} is odd; try another a` };
>   const half = modPow(a, BigInt(r / 2), n);
>   if (half === n - 1n) return { powers, r, factors: null, why: `a^(r/2) is −1 mod n, which gives only trivial factors; try another a` };
>   return { powers, r, factors: [gcd(half - 1n, n), gcd(half + 1n, n)], why: `gcd(${half} − 1, ${n}) and gcd(${half} + 1, ${n})` };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## AI coding agents set two factoring records in 2026

In September 2026, engineers at two companies used AI coding agents to factor challenge numbers of 862 and 896 bits, new records. The agents found no faster method. They ported existing software to graphics chips[^gpu] and ran it on spare machines. That puts retired 1024-bit keys within reach of large data centers, and leaves 2048 bits far off.

<details>
<summary>Mathematics</summary>

> <br>
>
> GNFS runs in five stages: polynomial selection, sieving, filtering, linear algebra and a square root. Sieving searches for a huge number of values whose factors are all small, called relations, and is where most of the time goes. It splits into millions of independent jobs, which suits thousands of GPUs. The linear algebra then combines relations into a congruence of squares, x² ≡ y² (mod n), and gcd(x − y, n) gives a factor.
>
> CADO-NFS, the open-source implementation behind RSA-240 and RSA-250, ran on ordinary processors. Both 2026 records moved its sieving onto GPUs. For RSA-260, Eric Lu at Cognition used the company's Devin agent to build and operate the GPU version, about 4,900 GPU-days on spare capacity, finishing on September 3. For RSA-896, Stephen Weis at Anthropic had Claude port CADO-NFS and run it as a low-priority job on up to 2,048 H100 GPUs between other work. The run took 10.07 days and about 30 GPU-years, finishing on September 19. Weis wrote that the work "did not meaningfully improve the runtime" of GNFS. Lu then filled the gap just below it, factoring RSA-270 (895 bits) on November 12.
>
> The formula in §2 puts these runs in proportion. A 1024-bit key is about 30 times the work of RSA-896, around 900 GPU-years, or about five months of 2,048 GPUs running full time. A 2048-bit key is about 35 billion times the work.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Weis's own conclusion was that RSA-1024 keys "are vulnerable to many actors with data center-level fleets of GPUs," and that the work "does not impact the security of deployed RSA-2048 keys."
>
> NIST retired 1024-bit keys for new signatures at the end of 2013, but they haven't disappeared. DKIM, which signs outgoing email so receivers can check which domain sent it, is one place they persist: RFC 8301, from 2018, still requires receivers to accept 1024-bit keys, and many domains have never rotated theirs. A factored DKIM key lets an attacker send mail that passes as the domain's own. Older smart cards, VPN appliances and embedded devices also hold 1024-bit keys that can't easily be replaced.
>
> What the agents supplied was engineering: porting a research code base to hardware it wasn't written for, and keeping a large, interruptible job running for days. That work used to need a specialist team.
>
> <br>

</details>

## The November 2026 RSA rumor was about lattices

In late November 2026, posts claimed an AI lab had broken RSA-2048, and Elon Musk replied that he had heard it "from a few people." On November 30, Anthropic published what its Claude models found: new mathematics about lattices[^lattice], the basis of RSA's planned replacements. None of it touched RSA, and the attack costs far too much to use.

<details>
<summary>Mathematics</summary>

> <br>
>
> The cryptographers who reviewed the results, the Cryptography Incident Review Group (CIRG), described the main one as "a quantum, quasi-polynomial-time algorithm for attacking certain module-lattice problems, including some versions of Ring- and Module-LWE." Learning with errors (LWE) asks for a secret vector given many linear equations with small random errors added. The ring and module versions build the equations from polynomials, which makes keys much smaller, and that algebraic structure is what the attack exploits.
>
> For module lattices of rank k over power-of-two cyclotomic rings of degree n, the attack's running time is n^(poly(k)·log n), which is quasi-polynomial in n when k is fixed. ML-KEM and ML-DSA, the NIST standards built on these problems, fix n = 256 and gain security by raising k (ML-KEM-512, -768 and -1024 use k = 2, 3 and 4). The speedup in n doesn't apply to them as specified. At those sizes the new attack is slower than attacks already known: CIRG wrote that "even (say) 2^1000 quantum operations would be far below its cost for the smallest parameter sets," and called its scale "galactic."
>
> Anthropic reported no improvement in classical attacks on any mainstream lattice scheme and none in quantum attacks on unstructured lattices, and CIRG read its other findings as strengthening the case for unstructured-lattice systems. Anthropic still said the results "lower our long-term confidence in structured lattices." CIRG's statement also notes a separate line of work, classical and slightly subexponential attacks on structured lattices that build on OpenAI's refutation of the Exponential Time Hypothesis.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> The rumor and the research ran in parallel for two weeks. Speculation started on November 15, according to Galaxy Digital's Alex Thorn, first about the signature schemes cryptocurrencies use and then about AI labs factoring large numbers. On November 16 Anthropic privately shared its results with several CIRG members. On November 25 Scott Aaronson wrote that he had "specific information" that labs would soon release "a major breakthrough in theoretical cryptanalysis" that would not endanger deployed systems. Musk's reply came on November 29. Anthropic published on November 30, and CIRG posted its assessment the same day. Critics including Ben Recht argued that a week of silence, more than the math, caused the scare.
>
> A break of RSA would be the easiest claim in cryptography to prove. The 617-digit RSA-2048 challenge number is public. Anyone who can factor it can post the two primes, and anyone else can check them with one multiplication. As of December 1, 2026, nobody has.
>
> Similar claims have come before:
>
> | When | Claim | What it was |
> |---|---|---|
> | March 2021 | Claus Schnorr's preprint: "This destroys the RSA cryptosystem." | A classical lattice method for factoring; others' tests found it far slower than claimed. |
> | December 2022 | Chinese researchers: RSA-2048 with 372 qubits | Built on Schnorr's method, with no evidence it scaled. |
> | November 2023 | An anonymous "QUALIA" letter said OpenAI's Q* model had broken AES-192 | Posted on 4chan and never substantiated. It concerned AES, a different cipher. |
> | November 2026 | A frontier AI lab had cracked RSA-2048 | Anthropic's lattice results, with no RSA factoring claim. |
>
> <br>

</details>

## Replacing RSA has started, and lattices remain the plan

The US standards agency, NIST, plans to retire RSA after 2035. Most of the replacements it chose rest on lattices, so the November results matter more for them than for RSA. The cryptographers who reviewed those results advised moving ahead, pairing new methods with older ones so one failing isn't fatal. Browsers already do this when they agree on keys.

<details>
<summary>Mathematics</summary>

> <br>
>
> NIST published its first three post-quantum standards in August 2024. Each replaces part of what RSA does, and each is larger.
>
> | Scheme | Job | Public key | Ciphertext or signature | Rests on |
> |---|---|---|---|---|
> | RSA-2048 | locking keys, signing | 256 bytes | 256 bytes | factoring |
> | ML-KEM-768 (FIPS 203) | agreeing on keys | 1,184 bytes | 1,088 bytes | module lattices |
> | ML-DSA-65 (FIPS 204) | signing | 1,952 bytes | 3,309 bytes | module lattices |
> | SLH-DSA-SHA2-128s (FIPS 205) | signing | 32 bytes | 7,856 bytes | hash functions |
>
> In March 2025 NIST also picked HQC, built on error-correcting codes, as a backup for ML-KEM that shares none of its mathematics.
>
> A hybrid runs an old and a new method side by side and derives the session key from both, so an attacker has to break both. The most widely deployed is X25519MLKEM768, which pairs elliptic-curve Diffie–Hellman with ML-KEM-768 in the TLS handshake; Chrome has used a hybrid like it by default since 2024. Signatures are moving more slowly, since certificates have to change across the whole web at once and each ML-DSA signature is more than ten times the size of an RSA one.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Candidates for RSA's replacement have been broken before, and far more completely than the November result. Rainbow, a signature finalist in NIST's competition, fell in February 2022 when Ward Beullens recovered keys with about a weekend on a laptop. SIKE, a key-agreement candidate, fell in July 2022 to Wouter Castryck and Thomas Decru, whose classical attack recovered the smallest version's key in about an hour on a single processor core.
>
> That history is behind CIRG's advice: choose "the highest security level each application can support," use hybrids, design systems so a scheme can be swapped out quickly, and have NIST standardize "additional public-key cryptosystems based on diverse designs, even at some cost in efficiency." It also warned against waiting: delay "would prolong reliance on existing systems that can be broken with far fewer quantum resources than this new attack requires," meaning RSA and elliptic curves. As CIRG member Vinod Vaikuntanathan put it on November 29, "Have Plan B and Plan C ready before Plan A breaks."
>
> <br>

</details>

---

The mechanism:

- [A Method for Obtaining Digital Signatures and Public-Key Cryptosystems](https://people.csail.mit.edu/rivest/Rsapaper.pdf), Rivest, Shamir and Adleman, Communications of the ACM, 1978.
- [RFC 8017: PKCS #1 v2.2](https://www.rfc-editor.org/rfc/rfc8017), IETF, November 2016: key formats, OAEP and PSS.
- [The Possibility of Secure Non-Secret Digital Encryption](https://cryptocellar.org/cesg/possnse.pdf), James Ellis, GCHQ, 1970, declassified 1997.

Factoring:

- [RSA numbers](https://en.wikipedia.org/wiki/RSA_numbers) and [Integer factorization records](https://en.wikipedia.org/wiki/Integer_factorization_records), Wikipedia, as of November 2026.
- [RSA-896](https://saweis.net/posts/rsa-896.html), Stephen A. Weis, September 2026.
- [Mining Your Ps and Qs: Detection of Widespread Weak Keys in Network Devices](https://factorable.net/), Heninger, Durumeric, Wustrow and Halderman, USENIX Security 2012.
- [The Return of Coppersmith's Attack (ROCA)](https://crocs.fi.muni.cz/public/papers/rsa_ccs17), Nemec, Sys, Svenda, Klinec and Matyas, ACM CCS 2017.

Quantum:

- [How to factor 2048 bit RSA integers with less than a million noisy qubits](https://arxiv.org/abs/2505.15917), Craig Gidney, May 2025, and Google's [Tracking the Cost of Quantum Factoring](https://blog.google/security/tracking-cost-of-quantum-factori/).
- [How to factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits](https://quantum-journal.org/papers/q-2021-04-15-433/), Gidney and Ekerå, Quantum, 2021.

The November 2026 rumor:

- [Initial Assessment of Anthropic's Findings on Lattice Cryptography](https://cirg.org/statements/1/), Cryptography Incident Review Group, November 30, 2026.
- [Elon Musk helped spread a rumor that an AI lab had cracked online banking's encryption](https://fortune.com/2026/12/01/elon-musk-rsa-encryption-rumor-anthropic-claude-post-quantum-lattice-cryptography/), Fortune, December 1, 2026.
- [Top cryptographers prepare for AI advances as rumors of encryption breakthroughs spread](https://www.coindesk.com/tech/2026/11/29/top-cryptographers-form-review-group-as-rumors-swirl-over-ai-breakthroughs-in-encryption), CoinDesk, November 29, 2026.

[^public]: The half of an RSA key pair that is published for anyone to use. It can lock messages for its owner and check its owner's signatures, but can't open or make them.
[^prime]: A whole number greater than 1 that only 1 and itself divide evenly, such as 2, 3, 5, 7 or 61.
[^bits]: A number's length written in binary. A 2048-bit number has 617 decimal digits.
[^mod]: Arithmetic that keeps only the remainder after dividing by a fixed number, the modulus. On a 12-hour clock, 9 + 5 = 2. Written "mod n".
[^hash]: A one-way scramble such as SHA-256. The same input always gives the same output, but the output can't be worked back to the input.
[^quantum]: A computer built from qubits, which can hold a blend of 0 and 1 and interfere with each other the way waves do. For a few problems, factoring among them, that gives an enormous speedup. For most problems it gives none.
[^gpu]: Graphics processing units: chips that run thousands of simple calculations side by side, now mostly used to train and run AI models.
[^lattice]: A regular grid of points in a space with hundreds of dimensions. Some problems about lattices, such as finding the grid point nearest a given spot, are believed to be hard even for quantum computers.
