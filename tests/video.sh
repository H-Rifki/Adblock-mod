#!/bin/sh
set -eu
t=$(mktemp -d)
export t
trap 'rm -rf "$t"' EXIT
tar xOf dist/*.ipk ./data.tar.gz | tar xOz ./usr/libexec/hornet-video | sed "s|/var/run/|$t/|g;s|/proc/net/nf_conntrack|$t/ct|g;s|/etc/adblock/hornet-block.selection|$t/manual|g;s|/tmp/resolv.conf.auto|$t/legacy|g;s|/tmp/resolv.conf.d/resolv.conf.auto|$t/wan|g;s|/usr/libexec/hornet-clock|$t/current|g" >"$t/video"
tar xOf dist/*.ipk ./data.tar.gz | tar xOz ./usr/bin/adblock.sh | sed -n "/^f_video_sync()/,/^}/p" | sed "s|/usr/libexec/hornet-video|$t/video|g;s|/var/run/|$t/|g" >"$t/hook"
chmod +x "$t/video"
tar xOf dist/*.ipk ./data.tar.gz | tar xOz ./usr/libexec/hornet-clock | sed "s|/var/run/|$t/|g;s|/usr/libexec/hornet-video|$t/video|g;s|/usr/libexec/hornet-telegram|true|g" >"$t/watch"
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
sed -i "1i #!/bin/sh" current uci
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
# Emulate a manual DNS reload with the watcher missing, using the packaged hook.
rm -f hornet-clock.enabled
echo 'nameserver 192.168.1.1' >wan
adb_enabled=1
adb_video=1
HORNET_ACTIVE=''
f_log(){ echo "$*" >&2; }
. ./hook
f_video_sync
test -s batch
grep -q '^apply ' hornet-video/last
adb_video=0
f_video_sync
test ! -e batch
adb_video=1
: >manual
f_video_sync
test ! -e batch
ACTIVE=tiktok
export ACTIVE
HORNET_ACTIVE=tiktok
f_video_sync
test -s batch
adb_enabled=0
f_video_sync
test ! -e batch
echo 'PASS DNS hook without watcher, opt-out, manual removal, schedule and disable'
# Simulate a single procd watcher tick with no earlier helper invocation.
touch hornet-clock.enabled
echo tiktok >manual
unset ACTIVE
echo '#!/bin/sh
exit 1' >sleep
chmod +x sleep
rm -rf hornet-video
sh ./watch watch rc10
test -s hornet-clock.tick
grep -q '^sync ' hornet-video/last
sh video status >report
grep -q 'TikTok manual ON' report
test -s batch
echo 'PASS watcher creates video state from a clean start'
cat >nft <<'END'
#!/bin/sh
case "$2" in
 set) echo "elements = { 203.0.113.1 expires 3m }";;
 chain) echo "ip daddr @v4_tiktok counter packets 32 bytes 911 drop";;
esac
END
cat >ct <<'END'
ipv4 tcp ESTABLISHED src=192.168.1.9 dst=203.0.113.1 dport=443 src=203.0.113.1 dst=8.8.8.8 [HW_OFFLOAD]
ipv4 udp src=192.168.1.9 dst=203.0.113.2 dport=443 [ASSURED]
ipv4 tcp ESTABLISHED src=192.168.1.8 dst=203.0.113.1 dport=443 [OFFLOAD]
END
SSH_CONNECTION='192.168.1.9 1234 192.168.1.1 22' sh video check >report
grep -q 'matches: 1 HW: 1 SW: 0' report
grep -q 'all apps): 1' report
if grep -Eq '192\.168|203\.0' report; then exit 1; fi
echo 'PASS aggregate IPv4 flow check isolates SSH client'
