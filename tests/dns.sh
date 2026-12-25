#!/bin/sh
set -eu
# Exercise the packaged backend priority logic with simulated process state.
logic=$(sed -n '/^		dns_list=/,/^		for dns in /{ /for dns in /!p; }' src/adblock.sh)
pidof() { case " $running " in *" $1 "*) return 0;; *) return 1;; esac; }
for running in dnsmasq smartdns 'dnsmasq smartdns' ''; do
 eval "$logic"
 case "$running:$dns_list" in
  dnsmasq:*dnsmasq*smartdns) ;;
  dnsmasq:*) exit 1;;
  *:*smartdns*dnsmasq) ;;
  *) exit 1;;
 esac
done
echo 'DNS priority OK'
