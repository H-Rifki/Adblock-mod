#!/bin/sh
set -eu
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
sed "s|/etc/adblock|$t|;s|/var/run/|$t/|" src/migrate.sh > "$t/migrate"
cd "$t"
printf '# saved\nOld.test\n' > adblock.blocklist
printf '@ads\n@level:strict\ndomain:old.test\ndomain:new.test\ntiktok\n' > hornet-block.selection
sh migrate
printf '# saved\nOld.test\nnew.test\n' | cmp - adblock.blocklist
printf '@ads\n@level:strict\ntiktok\n' | cmp - hornet-block.selection
sh migrate
printf '# saved\nOld.test\nnew.test\n' | cmp - adblock.blocklist
echo 'Legacy domains, comments, preset and service selection OK'
