#!/bin/sh
set -eu
t=$(mktemp -d)
export t
trap 'rm -rf "$t"' EXIT
tar xOf dist/*.ipk ./data.tar.gz | tar xOz ./usr/libexec/hornet-video | sed "s|/var/run/|$t/|g;s|/etc/adblock/hornet-block.selection|$t/manual|g;s|/tmp/resolv.conf.auto|$t/legacy|g;s|/tmp/resolv.conf.d/resolv.conf.auto|$t/wan|g;s|/usr/libexec/hornet-clock|$t/current|g" >"$t/video"
cd "$t"
export PATH="$t:$PATH"
touch hornet-clock.enabled manual
echo 'nameserver 192.168.1.1' >wan
echo 'echo "${ON:-1}"' >uci
echo 'echo "${ACTIVE:-}"' >current
cat >nslookup <<'END'
#!/bin/sh
test "$2" = 192.168.1.1 || exit 1
echo "$1" >>"$t/queries"
echo "Server: $2
Address: $2:53
Name: $1
Address: 192.168.0.1
Address: 127.0.0.1
Address: 10.2.1.1
Address: fd00::5
Address: 203.0.113.1
Address: 2600::1"
END
cat >nft <<'END'
#!/bin/sh
case "$1" in
 list) test -s "$t/batch";;
 delete) rm -f "$t/batch";;
 -f) cp "$2" "$t/batch";;
esac
END
chmod +x nft nslookup current uci
sh video sync youtube
test ! -f queries
echo tiktok >manual
ON=0 sh video sync
test ! -f queries
sh video sync
test "$(grep -c 'add element' batch)" = 2
grep -q '203.0.113.1' batch
grep -q '2600::1' batch
test "$(grep -c 'counter drop' batch)" = 4
grep -q '^pull-flv' queries
grep -q '^v16' queries
sh video sync
test "$(wc -l <queries)" = 13
: >manual
sh video sync
test ! -f batch
ACTIVE=tiktok sh video sync tiktok
test -s batch
sh video clear
test ! -f batch
echo 'PASS Video + LIVE opt-in, resolver, address filtering, cooldown, manual and scheduled removal (mock)'
echo tiktok >manual
mv wan legacy
echo 'nameserver 192.168.1.1' >legacy
echo 'nameserver 192.168.1.2' >wan
sh video sync
grep -q 'IPv4: 1 · IPv6: 1' hornet-video/status
sh video clear
rm wan legacy
if sh video sync; then exit 1; fi
grep -q 'WAN DNS unavailable' hornet-video/status
echo 'PASS alternate WAN DNS and missing resolver diagnosis'
