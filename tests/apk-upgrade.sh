#!/bin/sh
# Isolated APK transaction test. OpenWrt dependencies are simulated and no service hooks run.
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp dist/Adblock-mod-4.6.0.apk "$work/stable.apk"
cd "$work"
curl -fsSL --retry 3 https://github.com/H-Rifki/Adblock-mod/releases/download/v4.6.0-rc11/Adblock-mod-4.6.0-rc11.apk -o rc11.apk
echo '35d9fb8270a31183b690b50a7bdbda957aba0a45d9fa3730066ff5b6fd920650  rc11.apk' | sha256sum -c -
mkdir root fixture
echo test >fixture/test-only
apk mkpkg --files fixture -I name:openwrt-fixture -I version:1.0 -I arch:noarch -I 'provides:ca-bundle=1 coreutils=1 coreutils-sort=1 gawk=1 jshn=1 jsonfilter=1 libc=1 luci-base=1 rpcd=1' -o deps.apk
add() {
 apk --root "$work/root" --no-network --no-scripts --allow-untrusted add --initdb "$@"
}
add ./deps.apk ./rc11.apk
echo '# test existing settings' >>root/etc/config/adblock
add ./stable.apk
apk --root "$work/root" --no-network list --installed --manifest | grep -Fx 'hornet-adblock 4.6.0'
grep -Fx '# test existing settings' root/etc/config/adblock
test "$(wc -l <root/usr/share/hornet-adblock/services.tsv)" -eq 218
echo 'PASS RC11 upgrade with user configuration retained'
