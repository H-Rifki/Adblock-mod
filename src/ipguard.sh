#!/bin/sh
# Optional DNS learning. Only trusted packaged service IDs enter nft commands.
set -eu
dir=/var/run/hornet-ipguard
catalog=/usr/share/hornet-adblock/services.tsv
manual=/etc/adblock/hornet-block.selection
table=hornet_services
umask 077
mkdir -p "$dir"
has_table(){ nft list chain inet "$table" clients >/dev/null 2>&1; }
reset(){
 if has_table; then nft delete table inet "$table" || return 1; fi
 rm -f "$dir/ids" "$dir/active"
}
case "${1:-}" in
 clear) reset; exit;;
 prepare|sync) ;;
 *) exit 1;;
esac
tmp=$(mktemp -d "$dir/work.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
# Only allow one writer. Never execute values from UCI.
if command -v flock >/dev/null; then exec 8>"$dir/lock"; flock 8 || exit 1; fi
if [ "$1" = prepare ]; then
 requested=$(uci -q get adblock.global.adb_ipguard || :)
 awk -F '\t' -v ids="$requested" 'BEGIN{n=split(ids,a," ");for(i=1;i<=n;i++)keep[a[i]]=1}
  $1 in keep && $1~/^[a-z0-9_]+$/ && $1!="telegram"{print $1}' "$catalog" >"$tmp/ids"
 if [ ! -s "$tmp/ids" ]; then reset; exit; fi
 if ! dnsmasq --version 2>&1 | grep -Eq '(^|[[:space:]])nftset([[:space:]]|$)' || ! command -v nft >/dev/null; then
  reset; echo 'IP learning unavailable: dnsmasq nftset and nft required' >&2;exit 1
 fi
 awk -F '\t' 'NR==FNR {use[$1]=1;next}
  $1 in use {n=split($4,a," ");for(i=1;i<=n;i++)if(a[i]~/^[A-Za-z0-9_.-]+$/)
    print "nftset=/"a[i]"/4#inet#hornet_services#v4_"$1",6#inet#hornet_services#v6_"$1}' "$tmp/ids" "$catalog" >"$tmp/conf"
 if ! dnsmasq --test --conf-file="$tmp/conf" >/dev/null 2>&1; then reset; exit 1;fi
else
 [ -s "$dir/ids" ] || exit 0
 cp "$dir/ids" "$tmp/ids"
fi
{ cat "$manual" 2>/dev/null || :; printf '\n%s\n' "${2:-}"; } | awk 'NR==FNR{if($1~/^[a-z0-9_]+$/)ok[$1]=1;next} $0 in ok{print}' "$tmp/ids" - | sort -u >"$tmp/active"
exists=0
has_table && exists=1
if [ "$exists" = 0 ] || [ "$(cat "$tmp/ids")" != "$(cat "$dir/ids" 2>/dev/null)" ]; then
 {
  if [ "$exists" = 1 ] && [ -s "$dir/ids" ]; then
   echo "flush chain inet $table clients"
   while read -r old; do
    grep -Fxq "$old" "$tmp/ids" && continue
    echo "delete set inet $table v4_$old"
    echo "delete set inet $table v6_$old"
   done <"$dir/ids"
  else
   if [ "$exists" = 1 ]; then echo "delete table inet $table"; fi
   echo "add table inet $table"
   echo "add chain inet $table clients { type filter hook forward priority -11; policy accept; }"
  fi
  while read -r id; do
   if [ "$exists" = 1 ] && grep -Fxq "$id" "$dir/ids" 2>/dev/null; then continue; fi
   case "$id" in ''|*[!a-z0-9_]*) exit 1;; esac
   echo "add set inet $table v4_$id { type ipv4_addr; flags timeout; timeout 1h; size 1024; }"
   echo "add set inet $table v6_$id { type ipv6_addr; flags timeout; timeout 1h; size 1024; }"
  done <"$tmp/ids"
 } >"$tmp/batch"
elif [ "$1" = prepare ] || [ "$(cat "$tmp/active")" != "$(cat "$dir/active" 2>/dev/null)" ]; then
 echo "flush chain inet $table clients" >"$tmp/batch"
else
 exit 0
fi
# Exclude local and special addresses. Never drop entire provider prefixes.
# Return traffic has already undergone reverse NAT. Check the public
# source before the local destination exemption. Limit this to replies.
private='0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16, 224.0.0.0/4'
{
 echo "add rule inet $table clients ct direction reply ip saddr { $private } return"
 echo "add rule inet $table clients ct direction reply ip6 saddr != 2000::/3 return"
 while read -r id; do
  echo "add rule inet $table clients ct direction reply ip saddr @v4_$id counter drop"
  echo "add rule inet $table clients ct direction reply ip6 saddr @v6_$id counter drop"
 done <"$tmp/active"
 echo "add rule inet $table clients ip daddr { $private } return"
 echo "add rule inet $table clients ip6 daddr != 2000::/3 return"
} >>"$tmp/batch"
while read -r id; do
 echo "add rule inet $table clients ip daddr @v4_$id counter drop"
 echo "add rule inet $table clients ip6 daddr @v6_$id counter drop"
done <"$tmp/active" >>"$tmp/batch"
nft -f "$tmp/batch" || { reset; exit 1; }
mv "$tmp/ids" "$dir/ids"
mv "$tmp/active" "$dir/active"
if [ "$1" = prepare ]; then cat "$tmp/conf"; fi
