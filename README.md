# Adblock-mod 4.4.5 · Test build

Auto Restore keeps compressed snapshots in `/etc/adblock/auto-restore`. After upgrading, use Reload once while online. Check the directory for nonempty .gz files before rebooting. The first start without a backup needs a successful download. Check free space on /etc. The service reserves 8 MiB before writing each snapshot.

At boot, matching snapshots load before the online refresh. Auto Retry checks pending sources every 30 seconds and periodically tries a download even when DNS probes fail. Log entries include Auto Restore and Auto Retry. A failed source may keep its last working list. Feed sizes change over time.


DNS filtering for OpenWrt with an Ads toggle, service categories, and custom domain lists in LuCI.

![Adblock feature preview showing the Ads toggle and service categories in LuCI](preview.png)

*Illustration based on the package menus and features. The installed interface varies by LuCI version and theme.*

- An **Ads** toggle and categories under **Blocked Services**.
- **Allowlist**, **Blocklist**, and **Custom Feed Editor** to manage domains and list sources.
- **Overview**, **DNS Report**, and **Log View** for monitoring.

## Tools → Adblock Mod → Blocked Services

Enable **Block ads**, choose a level and press **Save changes** to activate it. Expand **Edit** to change website ads, mobile ad networks, ad trackers or extra domains for that profile. Reset restores the draft defaults for the selected profile. Save each profile separately. The pages automatically follow LuCI.

| Preset | Bundled entries | Coverage |
| --- | ---: | --- |
| Basic | 463 | Common advertising names |
| Balanced (new default) | 499 | Basic plus mobile networks and trackers |
| Strict | 45,923 | Entire bundled EasyList DNS subset |

Groups use name patterns, so a domain may serve several purposes. Counts exclude separate feeds, manual rules and allowlist effects. Existing enabled r8 Ads selections keep Strict coverage. Strict can interfere with apps and cannot guarantee removal of video ads served from content domains.

## Overview → Active feeds

Tap the middle tile to open or close quick feed controls. The number shows the active runtime count. Switches show the selection in the settings form. The three defaults stay visible alongside extra selected or active feeds. Use **Manage All Feeds** to open Feed Selection for other lists and categories.

**Reset Default Feeds** asks before replacing the selection with AdGuard Tracking, CERT Polska and OISD Big. **Apply** saves pending Overview settings and requests a restart. Review other unsaved edits first. Feed selections apply across all three profiles.

Automatic detection prefers a running dnsmasq over idle SmartDNS. If an earlier version saved SmartDNS and your router uses dnsmasq, choose dnsmasq in Advanced DNS Settings and use Save & Restart.

## Downloads

**Version 4.4.5** Fresh installations preselect AdGuard Tracking, CERT Polska and OISD Big. Adblock remains disabled until the user enables it. Existing configurations may retain their previous feed selections.

| Format | Package version | File |
| --- | --- | --- |
| APK | `4.4.5` | [Adblock-mod-4.4.5.apk](https://raw.githubusercontent.com/H-Rifki/Adblock-mod/6338ed2d0304b736282689726be9de231705c68d/dist/Adblock-mod-4.4.5.apk) |
| IPK | `4.4.5` | [Adblock-mod-4.4.5.ipk](https://raw.githubusercontent.com/H-Rifki/Adblock-mod/6338ed2d0304b736282689726be9de231705c68d/dist/Adblock-mod-4.4.5.ipk) |

[All releases](https://github.com/H-Rifki/Adblock-mod/releases) · [Changelog](CHANGELOG.md)

## Install over SSH

The automatic installer below selects the native package manager. Back up your settings first.

From your computer, connect with `ssh root@192.168.1.1`. Substitute your router’s IP address if needed. Then paste this block into the router’s SSH session. Review the [test installer](https://github.com/H-Rifki/Adblock-mod/blob/dev/auto-restore-4.4.5/install.sh) before running it as root.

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
    download "$d/install.sh" 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/dev/auto-restore-4.4.5/install.sh'
    echo '0e1345c6454bf058e2fc0f49842604d443820aecaa413e8c23c176aa83a7191a  '"$d/install.sh" | sha256sum -c -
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
    download 'Adblock-mod-4.4.5.ipk' 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/6338ed2d0304b736282689726be9de231705c68d/dist/Adblock-mod-4.4.5.ipk'
    printf '%s  %s\n' 'b28cd9ef8ee030271b73afa2ca9ab14f7c9401c279cd50faa7b5c32951208564' 'Adblock-mod-4.4.5.ipk' | sha256sum -c -
    opkg update
    opkg install "./Adblock-mod-4.4.5.ipk"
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
    download 'Adblock-mod-4.4.5.apk' 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/6338ed2d0304b736282689726be9de231705c68d/dist/Adblock-mod-4.4.5.apk'
    printf '%s  %s\n' '3b2396df18b717c91bd4d13af35e2ab9f7e6484947c6d977cc50935f3af9a857' 'Adblock-mod-4.4.5.apk' | sha256sum -c -
    apk update
    apk add --allow-untrusted "./Adblock-mod-4.4.5.apk"
)
```

The APK command allows installation of the local package after checking its checksum. Use trusted packages only. If the router cannot download from GitHub, copy the package from your computer using `scp -O PACKAGE_FILE root@192.168.1.1:/tmp/`. Then run `cd /tmp`, verify the copied package with the matching `printf ... | sha256sum -c -` command above, and run the corresponding package-manager update and local install commands only if verification succeeds. A feed refresh can still fail independently of the release download.

Open **Tools → Adblock Mod → Overview** in LuCI or check the service over SSH with `/etc/init.d/adblock status`.

[OpenWrt package manager reference](https://openwrt.org/docs/guide-user/additional-software/opkg-to-apk-cheatsheet)

## Building and testing

Run `./build.sh` from the repository root with GNU tar, gzip, curl and apk-tools 3.0.15. Use a root-mapped build environment for archive ownership, e.g. `unshare -Ur ./build.sh` where supported. Set APK to the absolute path of apk if needed. The script verifies the pinned r8 inputs and overlays src/. The original license notices remain in both packages. Check `cd dist && sha256sum -c SHA256SUMS` in a subshell. Run `sh tests/profiles.sh`, `sh tests/dns.sh`, `python tests/feeds.py` and `python tests/ui.py` from the repo root with Chromium on PATH and Python Playwright installed.

## Publishing future releases

Before publishing, add a new `## vX.Y.Z` section at the top of [CHANGELOG.md](CHANGELOG.md). Use **Added**, **Changed**, **Fixed**, **Removed**, **Feed updates** and **Compatibility & verification** headings as applicable; omit empty categories and document only actual, verified changes. The release workflow copies that version's section into the release notes under **What's new**, while retaining other release notes.

Use a tag like `v4.4.5` and attach `Adblock-mod-4.4.5.apk`, `Adblock-mod-4.4.5.ipk` and a `SHA256SUMS` file containing both SHA-256 hashes before publishing. The [release-note workflow](https://github.com/H-Rifki/Adblock-mod/actions/workflows/release-install-note.yml) generates the version-specific automatic SSH code. If assets were uploaded after publishing, run the workflow manually with the release tag. The test installer above is release-specific; for later versions use the matching release note.
