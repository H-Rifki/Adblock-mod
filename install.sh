#!/bin/sh
set -eu

project='Adblock-mod'

fail() {
    printf '%s: %s\n' "$project" "$1" >&2
    exit 1
}

[ "$(id -u)" -eq 0 ] || fail 'Connect to the router over SSH as root.'
if [ ! -r /etc/openwrt_release ] && [ ! -r /etc/openwrt_version ]; then
    fail 'OpenWrt firmware could not be detected.'
fi

manager=${1:-}
[ "$#" -le 1 ] || fail 'Usage: sh install.sh [opkg|apk]'
if [ -z "$manager" ]; then
    if command -v opkg >/dev/null 2>&1; then
        manager=opkg
        if command -v apk >/dev/null 2>&1; then
            fail 'Both opkg and apk are present. Run sh install.sh opkg or sh install.sh apk with the native package manager.'
        fi
    elif command -v apk >/dev/null 2>&1; then
        manager=apk
    else
        fail 'Neither opkg nor apk is available on this firmware.'
    fi
fi

case "$manager" in
    opkg)
        package='Adblock-mod-4.6.0-rc4.ipk'
        digest='31b48a873b304d7f8563b5830cec0be5baa225d4c9a16c4fc012b788894ce0c0'
        ;;
    apk)
        package='Adblock-mod-4.6.0-rc4.apk'
        digest='4ff9791e3ceaff4cd335d5ff55f4c8f00f48468e67ad6499f61a3f8a3cf20301'
        ;;
    *)
        fail 'Usage: sh install.sh [opkg|apk]'
        ;;
esac

for command in "$manager" sha256sum mktemp; do
    command -v "$command" >/dev/null 2>&1 || fail "Required command unavailable: $command."
done

if ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then
    fail 'Neither CURL nor WGET is available.'
fi

download() {
    if command -v curl >/dev/null 2>&1; then
        if curl -fL --proto '=https' --proto-redir '=https' --retry 3 --connect-timeout 15 --max-time 180 -o "$1" "$2"; then
            return 0
        fi
        echo 'CURL failed; trying WGET.' >&2
    fi
    if command -v wget >/dev/null 2>&1; then
        for attempt in 1 2 3; do
            rm -f "$1"
            if wget -T 30 -O "$1" "$2"; then return 0; fi
            sleep 2
        done
    fi
    rm -f "$1"
    echo 'Download failed. Check GitHub connectivity, DNS, proxy and TLS certificates.' >&2
    return 1
}

umask 077
work_dir=$(mktemp -d "/tmp/$project.XXXXXX") || fail 'Could not create a temporary directory.'
trap 'rm -rf "$work_dir"' EXIT
trap 'exit 1' HUP INT TERM
cd "$work_dir"

printf '%s: using %s to install %s.\n' "$project" "$manager" "$package"
download "$package" "https://raw.githubusercontent.com/H-Rifki/$project/9720997399acd7a366f25434abeffe1793202aad/dist/$package" || fail 'Download failed. Check internet access, TLS certificates, or the release URL.'
printf '%s  %s\n' "$digest" "$package" | sha256sum -c - || fail 'Checksum verification failed.'

case "$manager" in
    opkg)
        opkg update || fail 'Could not refresh the firmware package feeds.'
        opkg install "./$package" || fail 'Installation failed. Check the package-manager output for conflicts or missing dependencies.'
        ;;
    apk)
        apk update || fail 'Could not refresh the firmware package feeds.'
        # The release provides an unsigned local APK. The SHA-256 check above pins its bytes.
        if ! apk add --allow-untrusted "./$package"; then
            apk list --installed 2>/dev/null | grep '^hornet-adblock-' >&2 || :
            fail 'APK reported errors. Check the installed version above and /etc/init.d/adblock status before trying again. Review package errors separately.'
        fi
        ;;
esac

printf '%s: installation complete.\n' "$project"
