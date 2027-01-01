#!/bin/sh
# Build from the two pinned r8 packages with GNU tar and apk-tools 3.
set -eu
export LC_ALL=C
src=$PWD/src
out=$PWD/dist
apk=${APK:-apk}
v=4.6.0-rc11
ipkv=4.6.0~rc11
apkv=4.6.0_rc11
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
for ext in ipk apk; do
 if [ -n "${BASE_DIR:-}" ]; then cp "$BASE_DIR/old.$ext" "old.$ext"
 else curl -fsSL "https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r8/Adblock-mod-4.4.2-r8.$ext" -o "old.$ext"; fi
done
sha256sum -c <<'SUM'
a0c8e4e127e646fb1e8c3ca5f6ffd0b98df9d3eb2898a05c375ab2688aea3d72  old.ipk
907feb13338bd7dec4d8912c145c29e3d0306bccf5aa8620340f9a7dfd38fbf2  old.apk
SUM
mkdir ctrl data base
tar xzf old.ipk
tar xf control.tar.gz -C ctrl
tar xf data.tar.gz -C data
# Leave recovery options unset in the packaged config. Preserve live UCI choices.
if [ -f data/etc/config/adblock ]; then
 sed -i -E "/^[[:space:]]*option[[:space:]]+adb_auto(restore|retry)[[:space:]]/d" data/etc/config/adblock
fi
(cd base && "$apk" extract --allow-untrusted --no-chown ../old.apk)
"$apk" adbdump old.apk > dump
for hook in post-install post-upgrade pre-deinstall; do
 awk -v key="$hook:" '$1==key {p=1;next} p && !/^    / {exit} p {print substr($0,5)}' dump > "$hook"
 grep -q '^#!/bin/sh' "$hook"
done
# Embed the upgrade step in both package formats, without installing a new executable.
for hook in ctrl/postinst post-install post-upgrade; do
 awk -v file="$src/migrate.sh" '/^rm -f .*luci-indexcache/ {
   print "sh <<\"HORNET_MIGRATE\" || echo \"Adblock: check legacy manual domains\" >&2"
   while ((getline line < file)>0) print line
   print "HORNET_MIGRATE"
 }1' "$hook" > patched
 cat patched > "$hook"
 grep -q hornet-block.selection "$hook"
done
for hook in ctrl/prerm pre-deinstall; do
 sed -i '1a if [ -z "$IPKG_INSTROOT" ] \&\& [ -x /usr/libexec/hornet-telegram ]; then rm -f /var/run/hornet-clock.enabled; /usr/libexec/hornet-telegram clear || :; /usr/libexec/hornet-ipguard clear || :; /usr/libexec/hornet-video clear || :; fi' "$hook"
done
# TikTok-specific suffixes only. Do not block entire CDN providers.
catalog=data/usr/share/hornet-adblock/services.tsv
awk -F '\t' 'BEGIN{OFS=FS} $1=="tiktok"{$4=$4" tik-tokapi.com tiktok-minis.com tiktok-row.net tiktokcdn-us.com.edgesuite.net tiktokcdn.com.akamaized.net tiktokcdn.com.edgesuite.net tiktokd.net tiktokd.org tiktokeu-cdn.com tiktokglobalshopv.com tiktokminis.us tiktokshop.com tiktokstaticb.com tiktokv.com.edgekey.net tiktokv.com.edgesuite.net tiktokv.us tiktokvapp.com tiktokw.eu tiktokw.us ttcdn-us.com ttoverseaus.net ttwstatic.com tiktokcdn.liveplay.myqcloud.com tiktokcdn.com.liveplay.myqcloud.com tiktokcdn.com.queniuaa.com"}1' "$catalog" > catalog.tmp
awk -f "$src/catalog.awk" catalog.tmp "$src/services-extra.tsv" > merged.tsv
cat merged.tsv > "$catalog"
install -m755 "$src/tiktok.sh" data/usr/libexec/hornet-video
install -m755 "$src/ipguard.sh" data/usr/libexec/hornet-ipguard
install -m755 "$src/telegram.sh" data/usr/libexec/hornet-telegram
install -m755 "$src/clock.sh" data/usr/libexec/hornet-clock
res=data/www/luci-static/resources
install -m755 "$src/hornet.adblock" data/usr/libexec/rpcd/
install -m755 "$src/adblock.sh" data/usr/bin/
install -m755 "$src/adblock.init" data/etc/init.d/adblock
install -m644 "$src/access.json" data/usr/share/rpcd/acl.d/luci-app-adblock.json
install -m644 "$src/groups.awk" data/usr/share/hornet-adblock/
install -m644 "$src/luci-app-adblock.json" data/usr/share/luci/menu.d/
install -m644 "$src/block.js" "$src/overview.js" "$src/settings.js" "$src/checker.js" "$res/view/adblock/"
install -m644 "$src"/design.* "$res/hornet-adblock/"
desc='Adblock Mod for LuCI with editable Basic, Balanced and Strict DNS profiles.'
sed -i "s/^Version:.*/Version: $ipkv/;s/^Description:.*/Description: $desc/;s/^Installed-Size:.*/Installed-Size: $(du -sb data|cut -f1)/" ctrl/control
pack() {
 tar --format=gnu --mtime=@1798156800 --owner=0 --group=0 --sort=name -cf - "$@" > "$work/payload.tar"
 gzip -n9c "$work/payload.tar"
}
pack -C ctrl . > control.tar.gz
pack -C data . > data.tar.gz
pack ./control.tar.gz ./data.tar.gz ./debian-binary > "$out/Adblock-mod-$v.ipk"
cp -a base/lib/apk data/lib/
echo /usr/share/hornet-adblock/groups.awk >> data/lib/apk/packages/hornet-adblock.list
echo /usr/libexec/hornet-video >> data/lib/apk/packages/hornet-adblock.list
echo /usr/libexec/hornet-ipguard >> data/lib/apk/packages/hornet-adblock.list
echo /usr/libexec/hornet-telegram >> data/lib/apk/packages/hornet-adblock.list
echo /usr/libexec/hornet-clock >> data/lib/apk/packages/hornet-adblock.list
echo /www/luci-static/resources/view/adblock/checker.js >> data/lib/apk/packages/hornet-adblock.list
echo /www/luci-static/resources/view/adblock/settings.js >> data/lib/apk/packages/hornet-adblock.list
find data -exec touch -d @1798156800 {} +
"$apk" mkpkg --files data -I 'name:hornet-adblock' -I "version:$apkv" -I 'arch:noarch' \
 -I "description:$desc" -I 'license:GPL-3.0-or-later AND Apache-2.0 AND CC-BY-SA-3.0' \
 -I 'depends:ca-bundle coreutils coreutils-sort gawk jshn jsonfilter libc luci-base rpcd' \
 -I "provides:adblock=$apkv adblock-any=$apkv luci-app-adblock=$apkv luci-app-adblock-any=$apkv" \
 -I 'replaces:adblock luci-app-adblock' --script post-install:post-install \
 --script post-upgrade:post-upgrade --script pre-deinstall:pre-deinstall -o "$out/Adblock-mod-$v.apk"
cd "$out"
sha256sum "Adblock-mod-$v.apk" "Adblock-mod-$v.ipk" > SHA256SUMS
