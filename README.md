# Fastest Nested JSON Flattener to Dotted CSV

![bounty](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/ASEP9929/makefun-json-flattener-01/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/ASEP9929/makefun-json-flattener-01/reward.svg)

Entry for [Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce) on make.fun.

## What it does

Reads a JSON array of objects from the single file in `/input` (or
`$MAKEFUN_INPUT_DIR`), flattens nested plain objects into dotted column
names (`a.b.c`), keeps arrays as compact JSON strings, writes null and
missing fields as empty cells, sorts all column names in JavaScript's
default string order, and writes the CSV table to `/output` (or
`$MAKEFUN_OUTPUT_DIR`) with LF line ends and quoting only where a field
holds a comma, a quote, an LF or a CR.

## How it is fast

- `main.ts` is a one-line import of `main.mjs`, where the program lives.
- One `JSON.parse` of the whole input; no scanner of its own.
- A trie of key paths caches each path's dotted column name and column
  index, so repeated rows cost one hash lookup per key instead of
  rebuilding dotted names. A dotted key and the matching nested path
  share one column through a null-prototype map.
- Every row's cells go into one flat array of index/text pairs, so there
  is no per-row allocation.
- Output is accumulated in a string buffer and written in large pieces.
  Wide, sparse tables emit comma runs between the few filled cells;
  denser tables fill and join a full-width line array.

## Run

```sh
node main.ts
```

with the input file in `/input` and a writable `/output`, as the grader
mounts them.
