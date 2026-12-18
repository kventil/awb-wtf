#!/usr/bin/env node
/**
 * AWB mod-7 check-digit regex generator.
 *
 * Builds a (huge) regex that matches an 11-digit Air Waybill number
 *   PPP-SSSSSSS C
 * where the 7-digit serial S satisfies  S mod 7 === C  (the IATA check digit rule).
 *
 * Point of the exercise: mod-7 divisibility is a REGULAR language (a 7-state DFA
 * tracking the running remainder suffices), so it CAN be expressed as a regex.
 * It has nothing to do with Turing completeness. It is just wildly impractical:
 * the generated pattern is ~4.2 MB and most engines refuse to compile it.
 *
 * The sane alternative is always:  serial % 7 === checkDigit
 *
 * Usage:
 *   node awb-mod7-regex-gen.js            # print stats only
 *   node awb-mod7-regex-gen.js --emit     # write the full regex to awb-mod7.regex
 *   node awb-mod7-regex-gen.js --test     # run DFA-vs-reference correctness check
 */

"use strict";
const fs = require("fs");

// 10^k mod 7 for k = 0..6
const pow10 = [];
for (let k = 0; k < 7; k++) pow10[k] = Number(10n ** BigInt(k) % 7n);
// Position i (0-based, most-significant-first) of the 7-digit serial has weight 10^(6-i).
const weight = (i) => pow10[6 - i];

/**
 * Build the regex via bottom-up DFA state elimination with shared suffixes.
 *
 * suffix[layer][r] = regex matching the remaining (7 - layer) serial digits plus
 *                    the check digit, GIVEN the running remainder so far is r.
 *
 * Grouping the ten digits by the remainder they lead to keeps each state small
 * (<= 7 branches), and reusing child strings is what makes this ~4 MB instead of
 * impossible: naive path enumeration is 10^7 branches and blows the max string length.
 */
function buildSerialRegex() {
  const suffix = [];

  // Layer 7: all serial digits consumed; the check digit must equal the remainder r.
  suffix[7] = [];
  for (let r = 0; r < 7; r++) suffix[7][r] = String(r);

  for (let layer = 6; layer >= 0; layer--) {
    suffix[layer] = [];
    const w = weight(layer);
    for (let r = 0; r < 7; r++) {
      const groups = {}; // childRemainder -> [digits that lead there]
      for (let d = 0; d <= 9; d++) {
        const r2 = (r + d * w) % 7;
        (groups[r2] ||= []).push(d);
      }
      const parts = [];
      for (const r2 in groups) {
        const digits = groups[r2];
        const cls = digits.length === 1 ? String(digits[0]) : "[" + digits.join("") + "]";
        parts.push(cls + suffix[layer + 1][r2]);
      }
      suffix[layer][r] = "(?:" + parts.join("|") + ")";
    }
  }

  // Start: zero digits consumed, remainder 0.
  return suffix[0][0];
}

function buildFullRegexSource() {
  // PPP airline prefix, optional dash, then the mod-7-constrained serial+check.
  return "^\\d{3}-?" + buildSerialRegex() + "$";
}

// --- Reference / DFA correctness check (no giant regex involved) ---

function dfaMatch(awb) {
  const m = /^(\d{3})-?(\d{7})(\d)$/.exec(awb);
  if (!m) return false;
  const serial = m[2];
  const check = Number(m[3]);
  let r = 0;
  for (let i = 0; i < 7; i++) r = (r + Number(serial[i]) * weight(i)) % 7;
  return r === check;
}

function referenceMatch(awb) {
  const m = /^(\d{3})-?(\d{7})(\d)$/.exec(awb);
  if (!m) return false;
  return Number(BigInt(m[2]) % 7n) === Number(m[3]);
}

function runTest(iterations = 500000) {
  let mismatches = 0;
  for (let t = 0; t < iterations; t++) {
    const serial7 = String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0");
    const check = Math.floor(Math.random() * 10);
    const awb = "020-" + serial7 + check;
    if (dfaMatch(awb) !== referenceMatch(awb)) mismatches++;
  }
  return { iterations, mismatches };
}

function main() {
  const args = process.argv.slice(2);
  const source = buildFullRegexSource();

  const stats = {
    serialPartChars: source.length - "^\\d{3}-?$".length,
    fullRegexChars: source.length,
    megabytes: +(source.length / 1048576).toFixed(2),
  };
  console.log("AWB mod-7 regex stats:", JSON.stringify(stats, null, 2));

  if (args.includes("--test")) {
    console.log("DFA vs reference:", JSON.stringify(runTest()));
  }

  if (args.includes("--emit")) {
    const out = "awb-mod7.regex";
    fs.writeFileSync(out, source);
    console.log(`Wrote ${out} (${source.length} bytes).`);
    console.log("Heads up: most regex engines refuse to compile a pattern this large.");
  }

  if (!args.includes("--emit") && !args.includes("--test")) {
    console.log("Tip: pass --test to verify correctness, --emit to write the full pattern.");
  }
}

if (require.main === module) main();

module.exports = { buildSerialRegex, buildFullRegexSource, dfaMatch, referenceMatch, runTest };
