#!/bin/sh
# Run packaged helpers with simulated nft/conntrack. Never touch host rules.
set -eu
base=$PWD
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
cd "$t"
tar xOf "$base"/dist/*.ipk ./data.tar.gz |tar xz ./usr/libexec/hornet-telegram ./usr/libexec/hornet-clock
sed -e "s|/etc/adblock/hornet-block.selection|$t/manual|;s|/var/run/hornet-telegram|$t/state|" usr/libexec/hornet-telegram > tg
export PATH="$t:$PATH"
cat > uci <<'SH'
#!/bin/sh
case "$3" in
 adblock.global.adb_enabled) echo "${ON:-1}";;
 adblock.global.adb_telegram) echo "${MODE:-}";;
esac
SH
cat > nft <<'SH'
#!/bin/sh
echo "$*" >> actions
case "$*" in
 'list chain inet hornet_telegram tg_forward') test -s rules;;
 'delete table inet hornet_telegram') rm -f rules;;
 '-f -') if [ -n "$FAIL" ]; then cat >/dev/null;exit 1;fi; cat > rules;;
 *) exit 2;;
esac
SH
cat > conntrack <<'SH'
#!/bin/sh
[ -z "$LIMIT" ] || exit 1
echo "$*" >> evictions
SH
printf '#!/bin/sh\nexit 0\n' >logger
chmod +x uci nft conntrack logger
sh tg sync youtube
test ! -e rules
sh tg sync telegram
test "$(sh tg status)" = enhanced
grep -q 'ip6 daddr @ipv6_dc counter drop' rules
grep -q 'ip daddr @ipv4_dc counter drop' rules
test ! -e evictions
sh tg sync telegram
test "$(grep -c '^-f' actions)" = 1
MODE=strict LIMIT=1 sh tg sync telegram
test "$(sh tg status)" = limited
MODE=strict sh tg sync telegram
test "$(sh tg status)" = strict
test "$(grep -c '^-D -f ipv4 -d ' evictions)" = 9
test "$(grep -c '^-D -f ipv6 -d ' evictions)" = 5
MODE=strict sh tg sync telegram
test "$(wc -l < evictions)" = 15
sh tg sync ''
test ! -e rules
echo telegram > manual
sh tg sync ''
test -s rules
rm rules
sh tg sync ''
test -s rules
MODE=standard sh tg sync telegram
test ! -e rules
sh tg sync ''
ON=0 sh tg sync telegram
test ! -e rules
if FAIL=1 sh tg sync telegram; then exit 1; fi
test "$(sh tg status)" = failed
sh tg sync telegram
sh tg clear
test ! -e rules
for m in '00 00' '18 31' '23 59'; do
 test "$(echo telegram:0123456:0:1440 | sh usr/libexec/hornet-clock test 1 $m)" = telegram
done
test -z "$(echo telegram:0123456:0:1439 | sh usr/libexec/hornet-clock test 1 23 59)"
echo 'PASS: Telegram modes, schedule, removal, manual union, rebuild and failure reporting (mock firewall)'
