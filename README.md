# Adblock-mod

DNS filtering for OpenWrt with an Ads toggle, service categories, and custom domain lists in LuCI.

![Adblock feature preview showing the Ads toggle and service categories in LuCI](preview.png)

*Illustration based on the package menus and features. The installed interface varies by LuCI version and theme.*

- An **Ads** toggle and categories under **Blocked Services**.
- **Allowlist**, **Blocklist**, and **Custom Feed Editor** to manage domains and list sources.
- **Overview**, **DNS Report**, and **Log View** for monitoring.

## Downloads

| Format | Package version | File |
| --- | --- | --- |
| APK | `4.4.2-r7` | [Adblock-mod-4.4.2-r7.apk](https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.apk) |
| IPK | `4.4.2-r7` | [Adblock-mod-4.4.2-r7.ipk](https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.ipk) |

[All releases](https://github.com/H-Rifki/Adblock-mod/releases) · [Changelog](CHANGELOG.md)

## Install over SSH

**One automatic SSH command:** open the [latest release](https://github.com/H-Rifki/Adblock-mod/releases/latest) and copy the code under **Automatic installation via SSH (APK / IPK)**. It chooses the matching package manager automatically.


From your computer, connect with `ssh root@192.168.1.1`. Substitute your router’s IP address if needed. Then paste this block into the router’s SSH session. Review the [pinned installer](https://github.com/H-Rifki/Adblock-mod/blob/bcd3b500be9d6eb79c7d003e9fb5a451603b45c8/install.sh) before running it as root.

```sh
(
    set -e
    umask 077
    d=$(mktemp -d /tmp/Adblock-mod-install.XXXXXX)
    trap 'rm -rf "$d"' EXIT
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
    download "$d/install.sh" 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/bcd3b500be9d6eb79c7d003e9fb5a451603b45c8/install.sh'
    sh "$d/install.sh"
)
```

Downloads prefer CURL with HTTPS redirects, retry and timeout; WGET (including OpenWrt uclient-fetch) is the fallback. This works around the WGET timeout observed on an AW1000, not a system-wide OPKG or proxy fix.

The [installer](install.sh) detects the package manager supplied by your firmware, uses **IPK with `opkg`** or **APK with `apk`**, verifies the release SHA-256 checksum, refreshes the configured package feeds, and installs the package. If both managers are present, download `install.sh` and run it with the firmware’s native manager as the argument, for example `sh install.sh opkg`.

**Requirements** LuCI, RPCD, and package feeds that provide dependencies including `jshn`, `jsonfilter`, `coreutils-sort` and `gawk`. This package replaces files from `adblock` and `luci-app-adblock`; do not force installation over an existing package. If either is installed, review your configuration and resolve the conflict before switching packages. Compatibility depends on the firmware, LuCI version, and available dependencies. Installation on a router has yet to be tested.

### Manual installation with opkg

```sh
(
    set -e
    umask 077
    d=$(mktemp -d /tmp/Adblock-mod.XXXXXX)
    trap 'rm -rf "$d"' EXIT
    cd "$d"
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
    download 'Adblock-mod-4.4.2-r7.ipk' 'https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.ipk'
    printf '%s  %s\n' '84b251269e2b3e3e2333b3e71ae2c665ef5e220352853b81ff21746524ffb803' 'Adblock-mod-4.4.2-r7.ipk' | sha256sum -c -
    opkg update
    opkg install "./Adblock-mod-4.4.2-r7.ipk"
)
```

### Manual installation with apk

```sh
(
    set -e
    umask 077
    d=$(mktemp -d /tmp/Adblock-mod.XXXXXX)
    trap 'rm -rf "$d"' EXIT
    cd "$d"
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
    download 'Adblock-mod-4.4.2-r7.apk' 'https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.apk'
    printf '%s  %s\n' '2fc7d0e81bd962953f56b166fb6545cce3837f84d007dc47502955e65c897652' 'Adblock-mod-4.4.2-r7.apk' | sha256sum -c -
    apk update
    apk add --allow-untrusted "./Adblock-mod-4.4.2-r7.apk"
)
```

The APK command allows installation of the local package after checking its checksum. Use trusted packages only. If the router cannot download from GitHub, copy the package from your computer using `scp -O PACKAGE_FILE root@192.168.1.1:/tmp/`. Then run `cd /tmp`, verify the copied package with the matching `printf ... | sha256sum -c -` command above, and run the corresponding package-manager update and local install commands only if verification succeeds. A feed refresh can still fail independently of the release download.

Open **Tools → Adblock → Overview** in LuCI or check the service over SSH with `/etc/init.d/adblock status`.

[OpenWrt package manager reference](https://openwrt.org/docs/guide-user/additional-software/opkg-to-apk-cheatsheet)

## Publishing future releases

Before publishing, add a new `## vX.Y.Z-rN` section at the top of [CHANGELOG.md](CHANGELOG.md). Use **Added**, **Changed**, **Fixed**, **Removed**, **Feed updates** and **Compatibility & verification** headings as applicable; omit empty categories and document only actual, verified changes. The release workflow copies that version's section into the release notes under **What's new**, while retaining other release notes.

Use a tag like `v4.4.2-r8` and attach `Adblock-mod-4.4.2-r8.apk`, `Adblock-mod-4.4.2-r8.ipk` and a `SHA256SUMS` file containing both SHA-256 hashes before publishing. The [release-note workflow](https://github.com/H-Rifki/Adblock-mod/actions/workflows/release-install-note.yml) generates the version-specific automatic SSH code. If assets were uploaded after publishing, run the workflow manually with the release tag. The pinned installer above is release-specific; for later versions use the matching release note.
