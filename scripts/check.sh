#!/bin/sh
# Static checks first, then unit tests (2 workers), so the machine stays usable.
d=$(mktemp -d); rc=0
npx tsc --noEmit >"$d/tsc" 2>&1 & a=$!
npx oxlint client shared tests scripts >"$d/lint" 2>&1 & b=$!
wait $a || rc=1; wait $b || rc=1
npx vitest run --silent=false >"$d/test" 2>&1 & c=$!
wait $c || rc=1
for f in tsc lint test; do echo "== $f"; tail -"${LINES_MAX:-60}" "$d/$f"; done
rm -rf "$d"
echo "exit $rc"; exit $rc
