#!/bin/sh
set -eu
base=$PWD
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
cd "$t"
tar xf "$base"/dist/*.ipk
tar xf data.tar.gz
cat > mock <<'SH'
json_load() { :; }
json_get_type() { type=boolean; }
json_get_var() { case "$1" in enabled) enabled=$ON;; id) id=$ID;; esac; }
json_init() { :; }
json_add_boolean() { echo "$1 $2"; }
json_add_string() { echo "$1 $2"; }
json_dump() { :; }
uci() { echo 1; }
SH
printf '#!/bin/sh\n[ "$1" != reload ] || [ ! -f fail ]\n' > init
chmod +x init
sed -e "s|/usr/share/libubox/jshn.sh|$t/mock|;s|/etc/init.d/adblock|$t/init|;s|/usr/share/hornet-adblock|$t/usr/share/hornet-adblock|g;s|/etc/adblock/|$t/etc/adblock/|g;s|/var/run/|$t/|g" usr/libexec/rpcd/hornet.adblock > rpc
sel=etc/adblock/hornet-block.selection
call() { ID="$1" ON="$2" sh rpc call set </dev/null; }
save() { call "$1" "$2" | grep -q '^saved 1'; }
ads=usr/share/hornet-adblock/ads.domains
echo @ads > "$sel"
sh rpc domains | cmp - "$ads"
rm "$sel"
save ads 1
grep -qx @level:balanced "$sel"
for level in basic:1000 balanced:1110 strict:1111; do
 save "profile:$level" 1
 sh rpc domains > out
 echo "$level $(wc -l < out)"
done
cmp out "$ads"
for mask in 1000 0100 0010 0001; do
 save "profile:basic:$mask" 1
 sh rpc domains >> combined
done
sort combined > combined.sorted
sort "$ads" | cmp - combined.sorted
save profile:balanced:0101 1
save profile:strict:1100 1
save domain:example.org 1
save ads 0
test "$(sh rpc domains)" = example.org
save ads 1
for pair in basic:0001 balanced:0101 strict:1100 level:strict; do grep -Fxq "@$pair" "$sel"; done
cp "$sel" old
call profile:basic:1119 1 | grep -q 'error invalid'
touch fail
call profile:basic:1111 1 | grep -q 'error reload'
cmp old "$sel"
echo 'Profiles and rollback OK'
rm -f fail
printf '%s\n' 'uci() {
 case "$*" in
  *batch) sed -n "s/^set adblock.global.adb_enabled=//p" > power;;
  *get*) cat power;;
 esac
}' >> mock
printf '#!/bin/sh\necho "$1" >> calls\n[ "$1" != restart ] || [ ! -f fail ]\n' > init
echo 1 > power
save :power 0
test "$(cat power)" = 0
cmp old "$sel"
save ads 0
test "$(cat power)" = 0
save ads 1
test "$(cat power)" = 0
cp "$sel" rules
touch fail
call :power 1 | grep -q 'error reload'
test "$(cat power)" = 0
rm fail
save :power 1
test "$(cat power)" = 1
cmp rules "$sel"
test "$(grep -c ^restart calls)" = 3
echo 'Power OFF, rules preserved, restart rollback and ON OK'
echo youtube > "$sel"
sh rpc domains > manual
HORNET_ACTIVE=tiktok sh rpc domains > scheduled
test -s manual
test "$(wc -l < scheduled)" -gt "$(wc -l < manual)"
sh rpc domains | cmp - manual
echo 'Scheduled union preserves manual blocks OK'
cat >>mock <<'SH'
uci(){
 case "$*" in
  *'changes adblock') return 0;;
  *'get adblock.global.adb_ipguard') echo 'youtube tiktok';;
  *batch) cat >commands;;
  *) echo 1;;
 esac
}
SH
save learn:tiktok 0
grep -qx 'add_list adblock.global.adb_ipguard=youtube' commands
if grep -q tiktok commands; then exit 1; fi
save learn:all 1
test "$(grep -c '^add_list' commands)" = 144
call learn:unknown 1 | grep -q 'error invalid'
save :video 1
grep -qx 'set adblock.global.adb_video=1' commands
echo 'Scoped service preferences OK'
