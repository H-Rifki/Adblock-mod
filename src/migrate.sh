#!/bin/sh
# Only called during a live install. Copy first, then retire the old keys.
set -eu
cd /etc/adblock
src=hornet-block.selection
dst=adblock.blocklist
[ -s "$src" ] && grep -q '^domain:' "$src" || exit 0
lock=/var/run/hornet-adblock-block.lock
tmp=
locked=
cleanup() {
 [ -z "$tmp" ] || rm -rf "$tmp"
 [ -z "$locked" ] || rmdir "$lock.d"
}
trap cleanup EXIT
if command -v flock >/dev/null 2>&1; then
 exec 9>"$lock"
 flock -n 9
else
 mkdir -m700 "$lock.d"
 locked=yes
fi
command -v sha256sum >/dev/null
umask 077
tmp=$(mktemp -d .migrate.XXXXXX)
cp "$src" "$tmp/old"
if [ -f "$dst" ]; then cp "$dst" "$tmp/base"; else : >"$tmp/base"; fi
awk 'FILENAME==ARGV[1] {print;seen[tolower($1)]=1;next}
 /^domain:[a-z0-9.-]+$/ {d=substr($0,8);if (!seen[d]++) print d}' "$tmp/base" "$tmp/old" >"$tmp/list"
awk '!/^domain:[a-z0-9.-]+$/' "$tmp/old" >"$tmp/selection"
[ ! -f "$dst" ] || [ "$(sha256sum < "$tmp/base")" = "$(sha256sum < "$dst")" ]
mv "$tmp/list" "$dst"
[ "$(sha256sum < "$src")" = "$(sha256sum < "$tmp/old")" ]
mv "$tmp/selection" "$src"
