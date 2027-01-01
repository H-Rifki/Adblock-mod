#!/bin/sh
# Run with BusyBox ash. Stub only network, UCI, jshn and DNS service operations.
set -e
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
sed '/^# source required system libraries/,$d;s|/etc/init.d/adblock enabled|service_enabled|' src/adblock.sh >"$root/functions"
. "$root/functions"
test "$adb_autorestore" = 0 && test "$adb_autoretry" = 0 || exit 1
# Exercise opt-in behavior before testing manual recovery with both off.
adb_autorestore=1; adb_autoretry=1
adb_basedir="$root"; adb_store="$root/store"; adb_backupdir="$root/ram"; adb_finaldir="$root/dns"
mkdir "$adb_backupdir" "$adb_finaldir"
adb_cores=4; adb_locallist=""; adb_tld=0; adb_dnsdeny=0; adb_pidfile="$root/pid"
adb_gzipcmd=gzip; adb_zcatcmd=zcat; adb_catcmd=cat; adb_findcmd=find
adb_wccmd=wc; adb_sedcmd=sed; adb_awkcmd=awk; adb_sortcmd=sort
adb_feed='one two three'; adb_dnsuser="$(id -un)"; adb_action=reload
adb_fetchcmd=mock_fetch; adb_feedfile="$root/feeds"; echo x > "$adb_feedfile"
json_init(){ loaded=0; }
json_load_file(){ loaded=1; }
json_select(){ [ "$loaded" = 1 ]; }
json_get_var(){ case "$1" in src_url) src_url="https://$src_name.test/data";; src_rset) src_rset='{print $1}';; esac; }
mock_fetch(){
 echo "$src_name" >> "$root/requests"
 echo "$src_name.$generation.test" > "$1"
 [ ! -e "$root/down.$src_name" ]
}
f_dnsup(){ echo dns >> "$root/restarts"; }
f_sync_passwall2_dns(){ :; }
f_jsnup(){ loaded=0; }
f_log(){ echo "$*"; }
run(){
 set +e
 f_temp; f_feed_defs; f_main
 set -e
}
generation=old
run
list="$adb_finaldir/$adb_dnsfile"
test "$(wc -l <"$list")" = 3
test "$(ls "$adb_store"/*.gz|wc -l)" = 3
cp "$list" "$root/reference"
rm -rf "$adb_backupdir"; mkdir "$adb_backupdir"
adb_action=boot; : >"$root/requests"; generation=new
run
test ! -s "$root/requests"
cmp "$root/reference" "$list"
test -n "$adb_pending"
sleep(){ test "$1" = 30; loops=$((loops+1)); }
uci(){ echo "$enabled"; }
service_enabled(){ return 0; }
lookup(){ [ "$loops" -ge 2 ]; }
adb_lookupcmd=lookup; loops=0; enabled=1
f_retry_wait
test "$loops" = 2
enabled=0
if f_retry_wait; then exit 1; fi
touch "$root/down.two"
adb_action=retry; adb_wanted="$adb_pending"
run
test "$adb_pending" = ' two'
grep -Fxq two.old.test "$list"
grep -Fxq one.new.test "$list"
grep -Fxq three.new.test "$list"
: > "$root/requests"
adb_wanted="$adb_pending"
before=$(wc -l < "$root/restarts")
run
test "$(cat "$root/requests")" = two
test "$(wc -l < "$root/restarts")" = "$before"
rm "$root/down.two"
run
test -z "$adb_pending"
grep -Fxq two.new.test "$list"
echo 'PASS: offline boot, DNS readiness, disable, partial failure, retry, recovery'
# Cold boot with no snapshot and no DNS, then late WAN.
rm -rf "$adb_backupdir" "$adb_store"
mkdir "$adb_backupdir"; loops=0; enabled=1
adb_action=boot; : >"$root/requests"
run
test ! -s "$root/requests"
test -n "$adb_pending"
f_retry_wait
adb_wanted="$adb_pending"; adb_action=retry
run
test -z "$adb_pending"
test "$(wc -l <"$list")" = 3
# Reject a corrupt compressed snapshot and a stale cache for another rule.
rm -rf "$adb_backupdir"; mkdir "$adb_backupdir"
for file in "$adb_store"/*.gz; do echo bad >"$file"; done
loops=0; adb_action=boot; run
test -n "$adb_pending"
test ! -s "$list"
test ! -s "$adb_pidfile"
echo 'PASS: cold boot and corrupt cache'
adb_autorestore=0; adb_autoretry=0
# Dashboard and manual snapshot commands are extracted without system startup.
sed -n '/^f_manual_backup()/,/^case "\$adb_action" in/{ /^case "\$adb_action" in/!p; }' src/adblock.sh >"$root/ui"
. "$root/ui"
adb_action=retry;adb_wanted="$adb_pending"
run
test -z "$adb_pending"
rm -f "$adb_store"/*.gz
test "$(f_manual_backup)" = '3 0'
adb_reportdir="$root";adb_report=1
now=$(date '+%Y-%m-%d %H:%M:%S')
printf '%s private-client alpha.example NX\n%s private-client beta.example OK\n2020-01-01 00:00:00 private-client old.example NX\n' "$now" "$now" >"$root/adb_report.srt"
f_dashboard >"$root/out"
grep -q '^backup 3 ' "$root/out"
grep -q '^dns 2 1 ' "$root/out"
grep -q '^top alpha.example 1' "$root/out"
! grep -q 'private-client' "$root/out"
adb_action=restore; : > "$root/requests"
run
test ! -s "$root/requests"
test -z "$adb_pending"
test "$(wc -l <"$list")" = 3
test "$adb_health" = " one=restored two=restored three=restored"
adb_action=boot;adb_autorestore=0;loops=0
rm -rf "$adb_backupdir";mkdir "$adb_backupdir"
run
test ! -s "$list"
echo 'PASS: dashboard totals, manual backup, restore and disabled automatic restore'
key=match;feed_ram="$root/guard.gz";feed_disk="";src_tmpfile="$root/candidate";src_name=demo;adb_tmpdir="$root";src_url=https://demo.test
awk 'BEGIN{for(i=1;i<=405000;i++)print i".test"}'|gzip >"$feed_ram"
echo match >"$feed_ram.key"
awk 'BEGIN{for(i=1;i<=512;i++)print i".test"}' > "$src_tmpfile"
f_guard_feed
test "$(wc -l <"$src_tmpfile")" = 405000
test -s "$root/pending.demo"
if f_guard_feed;then exit 1;fi
key=other;echo one.test >"$src_tmpfile"
if f_guard_feed;then exit 1;fi
echo 'PASS: 405000 to 512 guard and different source identity'
