# I created a monster.

A regex that matches an AWB number and verifies its check digit. It is 4.19 MB and
crashes Node. Don't use it.

## The rule

An AWB is 11 digits: 3 prefix, 7 serial, 1 check digit. The check digit is the serial
mod 7.

## Why a regex can do this

Tracking a remainder mod 7 takes 7 states, and anything a finite automaton can do, a regex can do. So .. lets go!

## Should do:

```js
const AWB = /^(\d{3})-?(\d{7})(\d)$/;

function isValidAwb(s) {
  const m = AWB.exec(s.trim());
  return !!m && Number(m[2]) % 7 === Number(m[3]);
}
```

## What I did

`awb-mod7-regex-gen.js` writes the automaton out as a pattern: per digit position and
remainder, the ten digits are grouped by the remainder they lead to. Listing all 10^7
serials instead fails with `RangeError: Invalid string length`.

| | |
|---|---|
| Pattern size | 4,392,234 characters, 4.19 MB |
| Nesting depth | 7 |
| Automaton vs `serial % 7` | 0 mismatches in 500,000 random AWBs |
| `new RegExp()`, Node 26.15 arm64 | works |
| First `.test()` | `Fatal error: Check failed: is_int26(x)`, process aborts |

The tests check the automaton, not the regex. The regex itself has never matched
anything, because running it kills the process.

## Run it

```sh
node awb-mod7-regex-gen.js          # sizes
node awb-mod7-regex-gen.js --test   # automaton vs. modulo
node awb-mod7-regex-gen.js --emit   # write awb-mod7.regex
```
