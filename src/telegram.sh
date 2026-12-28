#!/bin/sh
# Telegram's published network list, https://core.telegram.org/resources/cidr.txt
# Only this static data enters nft syntax. No UCI strings or downloaded scripts.
v4='91.108.56.0/22 91.108.4.0/22 91.108.8.0/22 91.108.16.0/22 91.108.12.0/22 149.154.160.0/20 91.105.192.0/23 91.108.20.0/22 185.76.151.0/24'
v6='2001:b28:f23d::/48 2001:b28:f23f::/48 2001:67c:4e8::/48 2001:b28:f23c::/48 2a0a:f280::/32'
state=/var/run/hornet-telegram
selection=/etc/adblock/hornet-block.selection
record(){
 [ "$(cat "$state" 2>/dev/null)" != "$1" ] || return 0
 echo "$1" >"$state.$$" && mv "$state.$$" "$state"
 logger -t hornet-telegram "$1"
}
present(){ nft list chain inet hornet_telegram tg_forward >/dev/null 2>&1; }
clear_rules(){
 if present; then
  nft delete table inet hornet_telegram || { record cleanup_failed; return 1; }
 fi
 record "$1"
}
rules(){
 cat <<RULES
table inet hornet_telegram {
 set ipv4_dc {
  type ipv4_addr
  flags interval
  elements = { $(echo "$v4" | tr ' ' ',') }
 }
 set ipv6_dc {
  type ipv6_addr
  flags interval
  elements = { $(echo "$v6" | tr ' ' ',') }
 }
 chain tg_forward {
  type filter hook forward priority -10; policy accept;
  ip daddr @ipv4_dc counter drop
  ip saddr @ipv4_dc counter drop
  ip6 daddr @ipv6_dc counter drop
  ip6 saddr @ipv6_dc counter drop
 }
}
RULES
}
case "$1" in
 rules) rules; exit;;
 status)
  result=$(cat "$state" 2>/dev/null)
  case "$result" in enhanced|strict|limited) present || result=missing;; esac
  echo "${result:-inactive}";exit;;
 clear) clear_rules inactive; exit $?;;
 sync) ;;
 *) exit 1;;
esac
mode=$(uci -q get adblock.global.adb_telegram)
case "$mode" in '') mode=enhanced;; strict|enhanced) ;; *) clear_rules standard; exit $?;; esac
if [ "$(uci -q get adblock.global.adb_enabled)" != 1 ] ||
   { ! grep -qx telegram "$selection" 2>/dev/null && ! printf '%s\n' "$2" | grep -qx telegram; }; then
 clear_rules inactive; exit $?
fi
command -v nft >/dev/null || { record unavailable; exit 1; }
old=$(cat "$state" 2>/dev/null)
if ! present; then
 rules | nft -f - || { record failed;exit 1; }
 old=''
fi
if [ "$mode" = strict ] && [ "$old" != strict ]; then
 if ! command -v conntrack >/dev/null || ! conntrack -L -f ipv4 >/dev/null 2>&1; then
  record limited;exit 0
 fi
 # Evict only flows whose original destination belongs to the published list.
 # conntrack returns nonzero when no entry matches. Never flush the table.
 for subnet in $v4 $v6; do
  case "$subnet" in *:*) family=ipv6;; *) family=ipv4;; esac
  conntrack -D -f "$family" -d "$subnet" >/dev/null 2>&1 || :
 done
fi
record "$mode"
