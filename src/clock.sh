#!/bin/sh
# Evaluate local wall time on each tick, including the previous start day overnight.
active_services() {
 awk -F: -v day="$1" -v hour="$2" -v minute="$3" '
 BEGIN { now=hour*60+minute; prev=(day+6)%7 }
 NF==4 && $1~/^[a-z0-9_-]+$/ && $2~/^[0-6]+$/ && $3~/^[0-9]+$/ && $4~/^[0-9]+$/ && $3<1440 && ($4<1440 || ($3==0 && $4==1440)) {
   if (($3<$4 && index($2,day) && now>=$3 && now<$4) ||
       ($3>$4 && ((index($2,day) && now>=$3) || (index($2,prev) && now<$4)))) print $1
 }' | sort -u
}
current() {
 uci -q get adblock.global.adb_schedule | tr ' ' '\n' | active_services $(date '+%w %H %M')
}
case "$1" in
 test) shift; active_services "$@"; exit;;
 current) current; exit;;
 watch) ;;
 *) exit 1;;
esac
while [ -f /var/run/hornet-clock.enabled ]; do
 date +%s >/var/run/hornet-clock.tick
 active=$(current)
 /usr/libexec/hornet-telegram sync "$active"
 if [ "$(uci -q get adblock.global.adb_video)" = 1 ] || [ -d /var/run/hornet-video ]; then /usr/libexec/hornet-video sync "$active"; fi
 if [ -s /var/run/hornet-ipguard/ids ]; then /usr/libexec/hornet-ipguard sync "$active"; fi
 sleep 15 || exit 0
 [ -f /var/run/hornet-clock.enabled ] || exit 0
 [ ! -s /var/run/adblock.pid ] || continue
 [ "$(uci -q get adblock.global.adb_enabled)" = 1 ] || continue
 [ "$(jsonfilter -i /var/run/adb_runtime.json -e '@.adblock_status' 2>/dev/null)" = enabled ] || continue
 if [ "$(current)" = "$(cat /var/run/hornet-active 2>/dev/null)" ]; then
  hours=$(uci -q get adblock.global.adb_interval)
  case "$hours" in 6|12|24) ;; *) continue;; esac
  stamp=$(cat /var/run/hornet-refresh 2>/dev/null)
  case "$stamp" in ''|*[!0-9]*) continue;; esac
  [ $(( $(date +%s) - stamp )) -ge $((hours*3600)) ] || continue
 fi
 /etc/init.d/adblock reload
done
