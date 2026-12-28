#!/bin/sh
# Explicit opt-in. Only query fixed names through the WAN resolver.
set -eu
umask 077
dir=/var/run/hornet-video
mkdir -p "$dir"
clear(){
 rm -f "$dir/next" "$dir/retry"
 if nft list table inet hornet_video >/dev/null 2>&1; then nft delete table inet hornet_video; fi
}
wanted(){
 [ -f /var/run/hornet-clock.enabled ] &&
 [ "$(uci -q get adblock.global.adb_video)" = 1 ] &&
 { grep -Fxq tiktok /etc/adblock/hornet-block.selection 2>/dev/null ||
   printf '%s\n' "$1" | grep -Fxq tiktok; }
}
case "${1:-}" in
 clear) clear;exit;;
 sync) wanted "${2:-}" || { clear;exit; };;
 *) exit 1;;
esac
command -v nft >/dev/null || exit 1
now=$(date +%s)
next=$(cat "$dir/next" 2>/dev/null || :)
case "$next" in ''|*[!0-9]*) ;; *)
 if [ "$now" -lt "$next" ] && [ "$next" -le $((now+600)) ] && nft list chain inet hornet_video clients >/dev/null 2>&1; then exit; fi;;
esac
retry=$(cat "$dir/retry" 2>/dev/null || echo 0)
if [ "$retry" -gt "$now" ] && [ "$retry" -le $((now+120)) ]; then exit 0; fi
echo $((now+120)) >"$dir/retry"
dns=$(awk '$1=="nameserver" && $2~/^[0-9a-fA-F:.]+$/ && $2!~/^(127\.|0\.|::1$|::$)/ {print $2;exit}' /tmp/resolv.conf.d/resolv.conf.auto)
[ -n "$dns" ] || exit 1
tmp=$(mktemp -d "$dir/query.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
for host in www.tiktok.com api16-normal-c-useast1a.tiktokv.com api16-normal-c-alisg.tiktokv.com \
 v16.tiktokcdn.com v19.tiktokcdn.com v16m.tiktokcdn.com v16-webapp-prime.tiktok.com \
 pull-flv-f1-sg01.tiktokcdn.com pull-hls-f11-sg01.tiktokcdn.com pull-flv-l1-sg01.ttlivecdn.com; do
 if command -v timeout >/dev/null; then
  timeout 5 nslookup "$host" "$dns" >"$tmp/$host" 2>/dev/null &
 else
  nslookup "$host" "$dns" >"$tmp/$host" 2>/dev/null &
 fi
done
wait
# Never include the resolver, LAN, multicast or unspecified addresses.
awk -v resolver="$dns" '
 FNR==1 {answer=0}
 /^Name:/ {answer=1}
 answer && /^Address/ && $NF!=resolver {
  ip=$NF
  if(ip~/^[23][a-fA-F0-9][a-fA-F0-9][a-fA-F0-9]:[a-fA-F0-9:]+$/ && ip!~/^2001:db8:/) print "6",ip
  if(ip!~/^[0-9.]+$/ || split(ip,a,".")!=4)next
  for(i=1;i<=4;i++)if(a[i]=="" || a[i]>255 || a[i]~/^0[0-9]/)next
  if(a[1]==0 || a[1]==10 || a[1]==127 || a[1]>=224 ||
   (a[1]==100 && a[2]>=64 && a[2]<=127) || (a[1]==169 && a[2]==254) ||
   (a[1]==172 && a[2]>=16 && a[2]<=31) || (a[1]==192 && a[2]==168) ||
   (a[1]==198 && (a[2]==18 || a[2]==19))) next
  print "4",ip
 }' "$tmp"/* | sort -u | head -n 256 >"$tmp/addresses"
[ -s "$tmp/addresses" ] || exit 1
{
 if nft list table inet hornet_video >/dev/null 2>&1; then echo 'delete table inet hornet_video'; fi
 echo 'add table inet hornet_video'
 echo 'add chain inet hornet_video clients { type filter hook forward priority -12; policy accept; }'
 for v in 4 6; do
  proto=ip
  if [ "$v" = 6 ]; then proto=ip6; fi
  echo "add set inet hornet_video v$v { type ipv${v}_addr; flags timeout; timeout 15m; }"
  awk -v v="$v" '$1==v {print "add element inet hornet_video v"v" { "$2" }"}' "$tmp/addresses"
  echo "add rule inet hornet_video clients $proto daddr @v$v counter drop"
  echo "add rule inet hornet_video clients $proto saddr @v$v counter drop"
 done
} >"$tmp/batch"
wanted "$(/usr/libexec/hornet-clock current)" || { clear;exit; }
nft -f "$tmp/batch"
rm -f "$dir/retry"
echo $((now+600)) >"$dir/next"
