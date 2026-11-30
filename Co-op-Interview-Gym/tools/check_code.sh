#!/bin/sh
# Compile every C model solution with its tests and run it.
set -e
cd "$(dirname "$0")/../src/code"
tmp=$(mktemp -d)
for f in *.c; do
  sed -e '/---8<--- solution/d' -e 's#// ---8<--- tests##' "$f" > "$tmp/$f"
  gcc -std=c99 -Wall -Wextra -Werror -O2 "$tmp/$f" -o "$tmp/${f%.c}"
  "$tmp/${f%.c}"
done
echo "all C solutions compile cleanly and pass their tests"
