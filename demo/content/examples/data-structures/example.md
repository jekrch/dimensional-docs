---
dimensional: 0.5
layers: teach
---

# Bloom Filters

Example · Layers: the idea · how it works · why it works

A Bloom filter remembers which items it has seen in a fraction of the space the items take. It can answer "definitely not seen" or "probably seen", but never "definitely seen", and giving up that third answer is where the space savings come from.

## A Bloom filter trades certainty for space

A Bloom filter is a row of bits, all off to start. Adding an item switches on a few bits picked by hashing it. To check an item, look at its bits: if any is off, the item was never added. If all are on, it probably was, though other items may have switched those bits on between them. That case is a false positive[^false-positive].

<!-- dd:figure bloom-bits -->
*A 32-bit filter holding a few words, with the three bits each word hashes to.*
<!-- /dd:figure -->

<details>
<summary>How it works</summary>

> <br>
>
> A Bloom filter is an array of *m* bits and *k* independent hashes, each a hash function[^hash-function] that maps an item to one of the *m* positions. Adding an item sets the *k* bits its hashes name. A query computes the same *k* positions and reports the item present only if all of them are set.[@bloom1970]
>
> A query can't produce a false negative. An added item's bits were set when it went in, and nothing ever clears a bit, so they are all still set. A false positive happens when every one of a new item's *k* positions was set by other items. The chance of that grows as the array fills, so a filter is sized for the number of items it will hold.
>
> The filter never stores the items themselves, only bits, so its size depends on how many items it holds and the error rate allowed, not on how large each item is. A filter for a million URLs at a 1% error rate takes about 1.2 MB, whatever the URLs' length.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/bloom.ts#BloomFilter through=hash32 -->
> ```ts
> export class BloomFilter {
>   private bits: Uint8Array;
>
>   constructor(readonly m: number, readonly k: number) {
>     this.bits = new Uint8Array(Math.ceil(m / 8));
>   }
>
>   // Two hashes stand in for k (Kirsch and Mitzenmacher).
>   positions(item: string): number[] {
>     const h1 = hash32(item, 0x811c9dc5);
>     const h2 = (hash32(item, 0x9747b28c) | 1) >>> 0;
>     return Array.from({ length: this.k }, (_, i) => (h1 + i * h2) % this.m);
>   }
>
>   add(item: string) {
>     for (const p of this.positions(item)) this.bits[p >> 3] |= 1 << (p & 7);
>   }
>
>   mightContain(item: string): boolean {
>     return this.positions(item).every((p) => this.bits[p >> 3] & (1 << (p & 7)));
>   }
> }
>
> function hash32(s: string, seed: number): number {
>   let h = seed;
>   for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
>   // FNV-1a alone mixes its last characters poorly, so names that differ
>   // only at the end land on related bits. MurmurHash3's finaliser fixes it.
>   h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
>   h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
>   return (h ^ (h >>> 16)) >>> 0;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Errors climb as the bits fill up

Each item switches on a few more bits, so the share of bits already on keeps rising. A new item is only mistaken for an old one when all of its bits happen to be on, which is rare while the filter is mostly empty and common once it is mostly full.

<details>
<summary>How it works</summary>

> <br>
>
> After *n* items, each of the *kn* hash results has landed somewhere in the *m* bits. The chance that one particular bit has been missed by all of them is
>
> ```text
> (1 − 1/m)^(kn) ≈ e^(−kn/m)
> ```
>
> so the share of bits that are on is about `1 − e^(−kn/m)`. A false positive needs all *k* of a new item's bits to be on. Treating those as independent, the false positive rate is
>
> ```text
> p ≈ (1 − e^(−kn/m))^k
> ```
>
> The rate depends on *m* and *n* only through their ratio, the bits per item. Doubling both leaves it unchanged, which is why sizes are quoted per item.
>
> <br>

</details>

<details>
<summary>Why it works</summary>

> <br>
>
> The formula is not exact. It treats the share of bits that are on as fixed at its average, but that share varies a little from one filter to the next, and because the rate climbs faster than the share does, the average rate comes out a little higher than the rate at the average share. Bose and others showed in 2008 that the true rate is always somewhat higher than the formula, most visibly for small *m*.[@bose2008] The gap closes as *m* grows, and for filters of practical size the formula is what implementations use.
>
> The rate at 10 bits per item:
>
> | *k* | *p* |
> |---:|---:|
> | 1 | 9.5% |
> | 3 | 1.7% |
> | 5 | 0.94% |
> | 7 | 0.82% |
> | 9 | 0.91% |
>
> With too few hashes each check is weak, and with too many the array fills faster, so the rate bottoms out in between, at 7 here.
>
> <br>

</details>

## Sizing a filter takes two numbers

Decide how many items it must hold and how many false positives you can live with. Those two numbers fix the array's size and the number of hashes. About 10 bits per item gives a 1% error rate, and each further 5 bits cuts it roughly tenfold.

<!-- dd:figure bloom-rate -->
*The false positive rate against bits per item, on a log scale: for a chosen number of hashes, for the best number at each size, and as measured on a real filter of 500 words. Pick the bits and hashes with the sliders, or drag across the chart.*
<!-- /dd:figure -->

<details>
<summary>How it works</summary>

> <br>
>
> For a target rate *p* and *n* items, the best choices are
>
> ```text
> m = −n · ln p / (ln 2)²
> k = (m / n) · ln 2
> ```
>
> At that *k*, about half the bits end up set, and the rate is `(1/2)^k`. Every extra hash halves the error, and each one costs about 1.44 bits per item.
>
> | Target *p* | Bits per item | *k* |
> |---:|---:|---:|
> | 10% | 4.8 | 3 |
> | 1% | 9.6 | 7 |
> | 0.1% | 14.4 | 10 |
> | 0.01% | 19.2 | 13 |
>
> Hashes are rounded to a whole number, which costs a little. Computing *k* real hashes per item is also unnecessary: two hashes combined as `h₁ + i · h₂` perform as well as *k* independent ones.[@kirsch2006]
>
> <br>

</details>

<details>
<summary>Why it works</summary>

> <br>
>
> Write `q = e^(−kn/m)` for the share of bits left off, so `k = −(m/n) · ln q` and
>
> ```text
> ln p = k · ln(1 − q) = −(m/n) · ln q · ln(1 − q)
> ```
>
> For fixed bits per item, minimising *p* means maximising ln *q* · ln(1 − *q*), which is symmetric in *q* and `1 − q`, so the best is `q = 1/2`. Then `k = (m/n) · ln 2` and `ln p = −(m/n) · (ln 2)²`, which rearranges to the size above.
>
> An exact optimum would store only `log₂(1/p)` bits per item, so a Bloom filter uses `1/ln 2 ≈ 1.44` times the minimum. Cuckoo filters and xor filters come closer to it.[@fan2014; @graf2020]
>
> <br>

</details>

## Removing an item needs counters

Clearing an item's bits would also clear bits that other items share, and those items would start failing their checks. A plain Bloom filter can only grow. Replacing each bit with a small counter lets items be removed, at several times the space.

<details>
<summary>How it works</summary>

> <br>
>
> A counting Bloom filter keeps a counter in each slot instead of a bit.[@fan2000] Adding an item increments its *k* counters, removing it decrements them, and a query checks that all *k* are above zero. Removing an item that was never added corrupts the counts, so the filter only works where removals are known to match earlier additions.
>
> Four-bit counters are the usual choice. One overflows only after sixteen items hash to the same slot, which at sensible sizes almost never happens, but the filter takes four times the space of a plain one.[@fan2000]
>
> <br>

</details>

---

Start here:

- [Bloom filter](https://en.wikipedia.org/wiki/Bloom_filter), Wikipedia: the formulas above, with variants and uses.

Papers:

- Burton H. Bloom, "Space/Time Trade-offs in Hash Coding with Allowable Errors", Communications of the ACM 13(7), 1970.
- Adam Kirsch and Michael Mitzenmacher, "Less Hashing, Same Performance: Building a Better Bloom Filter", ESA 2006.
- Li Fan, Pei Cao, Jussara Almeida and Andrei Broder, "Summary Cache: A Scalable Wide-Area Web Cache Sharing Protocol", IEEE/ACM Transactions on Networking 8(3), 2000.
- Prosenjit Bose et al., "On the False-Positive Rate of Bloom Filters", Information Processing Letters 108(4), 2008.
- Bin Fan, David Andersen, Michael Kaminsky and Michael Mitzenmacher, "Cuckoo Filter: Practically Better Than Bloom", CoNEXT 2014.
- Thomas Mueller Graf and Daniel Lemire, "Xor Filters: Faster and Smaller Than Bloom and Cuckoo Filters", ACM Journal of Experimental Algorithmics 25, 2020.

[^false-positive]: A "probably seen" answer for an item that was never added.
[^hash-function]: A function that turns an item into a number that looks random but is always the same for the same item.
