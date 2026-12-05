#!/usr/bin/env bash
# Checks the app's version number (see CLAUDE.md, "Every change bumps the version in four places").
# 1. The four places must hold the same number, or the phone can reload-loop or keep the old app.
# 2. If a base version is given (main's version.json), the new number must be bigger.
# Usage: check-version.sh [base_version]
set -u
cd "$(dirname "$0")/../.."

sw=$(grep -oE "const CACHE *= *'[0-9]+'" sw.js | grep -oE '[0-9]+')
launcher=$(grep -oE 'var BUILD="[0-9]+"' index.html | grep -oE '[0-9]+')
vjson=$(grep -oE '"v" *: *"[0-9]+"' version.json | grep -oE '[0-9]+' | tail -1)
build=$(grep -oE "export const BUILD *= *'[0-9]+'" app/js/build.js | grep -oE '[0-9]+')

echo "sw.js CACHE           : ${sw:-missing}"
echo "index.html BUILD      : ${launcher:-missing}"
echo "version.json v        : ${vjson:-missing}"
echo "app/js/build.js BUILD : ${build:-missing}"

fail=0
for v in "$sw" "$launcher" "$vjson" "$build"; do
  if [ -z "$v" ]; then echo "::error::A version number could not be found (see the list above)."; fail=1; break; fi
done
if [ $fail -eq 0 ] && { [ "$sw" != "$vjson" ] || [ "$launcher" != "$vjson" ] || [ "$build" != "$vjson" ]; }; then
  echo "::error::The four version numbers don't match. Set all four to the same new number (date +%s)."
  fail=1
fi

base=${1:-}
if [ $fail -eq 0 ] && [ -n "$base" ]; then
  echo "main's version.json   : $base"
  if [ "$vjson" -le "$base" ]; then
    echo "::error::The version wasn't bumped: it must be bigger than main's ($base). Use date +%s in all four places."
    fail=1
  fi
fi

[ $fail -eq 0 ] && echo "Version OK."
exit $fail
