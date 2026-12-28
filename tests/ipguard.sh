#!/bin/sh
set -eu
base=$PWD
t=$(mktemp -d)
export t
trap 'rm -rf "$t"' EXIT
cd "$t"
tar xf "$base"/dist/*.ipk
tar xf data.tar.gz
export PATH="$t:$PATH"
for file in usr/libexec/hornet-ipguard usr/libexec/rpcd/hornet.adblock; do
 sed -e "s|/var/run/hornet-ipguard|$t/state|g;s|/etc/adblock/hornet-block.selection|$t/manual|g;s|/usr/share/hornet-adblock/services.tsv|$t/catalog|g" "$file" > "${file##*/}"
done
cp usr/share/hornet-adblock/services.tsv catalog
n=0
while IFS="$(printf '\t')" read -r id cat name domains icon; do
 echo "$domains" | tr ' ' '\n' > expected
 test -s expected
 echo "$id" > manual
 sh hornet.adblock domains > actual
 cmp expected actual
 : >manual
 HORNET_ACTIVE="$id" sh hornet.adblock domains > actual
 cmp expected actual
 n=$((n+1))
done <catalog
test "$n" = 145
echo "PASS $n manual and $n scheduled domain expansions"
cat > nft <<'END'
#!/bin/sh
case "$1" in
 list) test -f "$t/batch";;
 -f) cp "$2" "$t/batch";;
 delete) rm -f "$t/batch";;
 *) exit 1;;
esac
END
printf '%s\n' '#!/bin/sh' 'echo "$IDS"' >uci
printf '%s\n' '#!/bin/sh' 'echo "options: IPv6 ${FEATURE:-nftset}"' >dnsmasq
chmod +x nft uci dnsmasq
export IDS="$(cut -f1 catalog | tr '\n' ' ') invalid"
sh hornet-ipguard prepare >conf
test "$(wc -l < state/ids)" = 144
for host in tiktokcdn.com tiktokv.com ttlivecdn.com tiktokvapp.com; do grep -Fq "nftset=/$host/4#inet#hornet_services#v4_tiktok,6#inet#hornet_services#v6_tiktok" conf; done
grep -q 'timeout 1h' batch
echo tiktok >manual
sh hornet-ipguard sync youtube
grep -q '@v4_tiktok counter drop' batch
grep -q '@v6_youtube counter drop' batch
grep -q 'ct direction reply ip saddr @v4_tiktok counter drop' batch
grep -q 'ct direction reply ip6 saddr @v6_youtube counter drop' batch
awk '/saddr @v4_tiktok/{x=NR} /ip daddr .*return/{if(!x||x>=NR)exit 1}' batch
if grep -q 'delete table' batch; then exit 1; fi
IDS=tiktok sh hornet-ipguard prepare >/dev/null
grep -q 'delete set .*v4_youtube' batch
if grep -q 'delete set .*v4_tiktok' batch; then exit 1; fi
: >manual
sh hornet-ipguard sync
grep -q 'flush chain' batch
if grep -q 'counter drop' batch; then exit 1; fi
if FEATURE=no-nftset sh hornet-ipguard prepare; then exit 1; fi
test ! -f batch
echo 'PASS mock nftset learning, manual + scheduled union, removal and fallback'
echo tiktok >manual
sh hornet-ipguard prepare tiktok >/dev/null
: > manual
sh hornet-ipguard sync tiktok
grep -q '@v4_tiktok counter drop' batch
sh hornet-ipguard sync
if grep -q '@v4_tiktok counter drop' batch; then exit 1; fi
chain='ct direction reply ip saddr @v4_tiktok counter packets 4 bytes 555 drop
ip daddr @v4_tiktok counter packets 6 bytes 120 drop
ip6 daddr @v6_tiktok counter packets 2 bytes 200 drop
ip daddr @v4_youtube counter packets 7 bytes 233 drop'
sed -n '/stats=$(printf/,/hits\[id\]}.*)/p' hornet.adblock >parse
. ./parse
test "$stats" = 'tiktok=12'
echo 'PASS manual OFF during schedule, expiry and dual-stack packet counters'
