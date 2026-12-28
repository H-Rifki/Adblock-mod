#!/bin/sh
# Explicit opt-in. Only query fixed names through the WAN resolver.
set -eu
umask 077
dir=/var/run/hornet-video
# Aggregate only this SSH client's tracked IPv4 flows. Never print peer IPs.
if [ "${1:-}" = check ]; then
 client=${SSH_CONNECTION:-${SSH_CLIENT:-}}
 client=${client%% *}
 case "$client" in ''|*[!0-9.]*) echo 'Use IPv4 SSH from the phone being tested'; exit 1;; esac
 tmp=$(mktemp -d /tmp/hornet-check.XXXXXX)
 trap 'rm -rf "$tmp"' EXIT
 for table in hornet_services hornet_video; do
  setname=v4
  if [ "$table" = hornet_services ]; then setname=v4_tiktok; fi
  if nft list set inet "$table" "$setname" >"$tmp/set" 2>/dev/null; then
   awk '{for(i=2;i<=NF;i++)if($i=="expires" && $(i-1)~/^[0-9.]+$/)print $(i-1)}' "$tmp/set" >"$tmp/$table"
   echo "$table IPv4: $(wc -l <"$tmp/$table")"
  else
   echo "$table missing"
   : >"$tmp/$table"
  fi
  nft list chain inet "$table" clients 2>/dev/null | awk -v t="$table" '
   /counter packets/ && (t=="hornet_video" || /@v[46]_tiktok /) {for(i=1;i<NF;i++)if($i=="packets")n+=$(i+1);seen=1}
   END{if(seen)print "Drops:",n+0;else print "Rules missing"}'
 done
 if [ -r /proc/net/nf_conntrack ]; then
  source=/proc/net/nf_conntrack
 elif command -v conntrack >/dev/null && conntrack -L -f ipv4 -s "$client" >"$tmp/flows" 2>/dev/null; then
  source="$tmp/flows"
 else
  echo 'Flow data unavailable'; exit 0
 fi
 awk -v client="$client" '
  FILENAME!=ARGV[3] {known[$1]=1;next}
  {
   src=dst=port=""
   for(i=1;i<=NF;i++){
    if(!src && $i~/^src=/)src=substr($i,5)
    if(!dst && $i~/^dst=/)dst=substr($i,5)
    if(!port && $i~/^dport=/)port=substr($i,7)
   }
   if(src!=client || !dst)next
   if(dst in known){
    matched++
    if(/\[HW_OFFLOAD\]/)hw++
    else if(/\[OFFLOAD\]/)sw++
   }else if(port==443 && /ASSURED|ESTABLISHED|OFFLOAD/)other++
  }
  END{print "Phone IPv4 tracked matches:",matched+0,"HW:",hw+0,"SW:",sw+0;print "Other 443 flows (all apps):",other+0}' "$tmp/hornet_services" "$tmp/hornet_video" "$source"
 exit
fi
if [ "${1:-}" = status ]; then
 for k in adb_enabled adb_video; do echo "$k=$(uci -q get adblock.global.$k || echo unset)"; done
 if grep -Fxq tiktok /etc/adblock/hornet-block.selection 2>/dev/null; then echo "TikTok manual ON"; else echo "TikTok manual OFF"; fi
 echo "Now $(date +%s) / Watcher $(cat /var/run/hornet-clock.tick 2>/dev/null || echo missing)"
 echo "Last $(cat "$dir/last" 2>/dev/null || echo missing)"
 cat "$dir/status" 2>/dev/null || echo "No video status"
 nft list chain inet hornet_video clients
 exit
fi
mkdir -p "$dir"
# The watcher and DNS apply path may run at the same time.
if command -v flock >/dev/null; then
 exec 8>"$dir/lock"
 flock 8 || exit 1
fi
origin=${1:-}
clear(){
 rm -f "$dir/last" "$dir/next" "$dir/retry" "$dir/status"
 if nft list table inet hornet_video >/dev/null 2>&1; then nft delete table inet hornet_video; fi
}
wanted(){
 { [ "$origin" = apply ] || [ -f /var/run/hornet-clock.enabled ]; } &&
 [ "$(uci -q get adblock.global.adb_enabled)" = 1 ] &&
 [ "$(uci -q get adblock.global.adb_video)" = 1 ] &&
 { grep -Fxq tiktok /etc/adblock/hornet-block.selection 2>/dev/null ||
   printf '%s\n' "$1" | grep -Fxq tiktok; }
}
case "${1:-}" in
 clear) clear;exit;;
 apply|sync) wanted "${2:-}" || { clear;exit; };;
 *) exit 1;;
esac
echo "$origin $(date +%s)" >"$dir/last"
fail(){ echo "$1" >"$dir/status"; logger -t hornet-video "$1" 2>/dev/null || :; exit 1; }
command -v nft >/dev/null || fail "nft missing"
command -v nslookup >/dev/null || fail "nslookup missing"
now=$(date +%s)
next=$(cat "$dir/next" 2>/dev/null || :)
case "$next" in ''|*[!0-9]*) ;; *)
 if [ "$now" -lt "$next" ] && [ "$next" -le $((now+600)) ] && nft list chain inet hornet_video clients >/dev/null 2>&1; then exit; fi;;
esac
retry=$(cat "$dir/retry" 2>/dev/null || echo 0)
if [ "$origin" != apply ] && [ "$retry" -gt "$now" ] && [ "$retry" -le $((now+120)) ]; then exit 0; fi
echo $((now+120)) >"$dir/retry"
# Use only resolvers listed by the router. Do not substitute public DNS.
resolvers=$(
 for file in /tmp/resolv.conf.d/resolv.conf.auto /tmp/resolv.conf.auto; do
  if [ -r "$file" ]; then awk '$1=="nameserver" {print $2}' "$file"; fi
 done | awk '/^[0-9a-fA-F:.]+$/ && /[.:]/ && !/^(127\.|0\.|::1$|::$)/ && !seen[$0]++' | head -n2
)
[ -n "$resolvers" ] || fail "WAN DNS unavailable"
echo "Resolving video hosts" >"$dir/status"
tmp=$(mktemp -d "$dir/query.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
for dns in $resolvers; do
for host in api16-normal.tiktokv.com pull-hls-l11-gcp01.tiktokcdn.com pull-flv-c58-tt01.tiktokcdn.com www.tiktok.com api16-normal-c-useast1a.tiktokv.com api16-normal-c-alisg.tiktokv.com \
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
awk -v servers="$resolvers" '
 BEGIN {n=split(servers,s,"\n");for(i=1;i<=n;i++)server[s[i]]=1}
 FNR==1 {answer=0}
 /^[[:space:]]*Name:/ {answer=1}
 answer && /^Address/ {
  ip=$2
  if(ip~/^[0-9]+:$/ && NF>=3)ip=$3
  if(ip in server)next
  if(ip~/^[23][a-fA-F0-9][a-fA-F0-9][a-fA-F0-9]:[a-fA-F0-9:]+$/ && ip!~/^2001:db8:/) print "6",ip
  if(ip!~/^[0-9.]+$/ || split(ip,a,".")!=4)next
  for(i=1;i<=4;i++)if(a[i]=="" || a[i]>255 || a[i]~/^0[0-9]/)next
  if(a[1]==0 || a[1]==10 || a[1]==127 || a[1]>=224 ||
   (a[1]==100 && a[2]>=64 && a[2]<=127) || (a[1]==169 && a[2]==254) ||
   (a[1]==172 && a[2]>=16 && a[2]<=31) || (a[1]==192 && a[2]==168) ||
   (a[1]==198 && (a[2]==18 || a[2]==19))) next
  print "4",ip
 }' "$tmp"/* | sort -u | head -n 256 >"$tmp/addresses"
[ ! -s "$tmp/addresses" ] || break
rm -f "$tmp/addresses"
done
[ -s "$tmp/addresses" ] || fail "No usable WAN DNS answers"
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
nft -f "$tmp/batch" || fail "Firewall rejected IP rules"
awk '$1==4{a++} $1==6{b++} END{printf "IPv4: %d · IPv6: %d\n",a,b}' "$tmp/addresses" >"$dir/status"
rm -f "$dir/retry"
echo $((now+600)) >"$dir/next"
