# Adblock-mod 4.6.0-rc10 · Test build

[Install over SSH](#install-over-ssh) · [Changes](CHANGELOG.md)

## Before installing

Back up /etc/config/adblock and /etc/adblock off the router. This test build has been exercised with simulated LuCI and OpenWrt services. Real hardware, procd scheduling and upgrade paths still require verification. The APK is unsigned. The installer verifies the package SHA-256 before installation.

**Xiaomi Mi Router 4A Gigabit and other 128 MB routers** require a compatible OpenWrt installation with LuCI, package dependencies and sufficient free space. Do not run this installer on stock MiWiFi. Check with `ubus call system board`, `free` and `df -h /overlay`. The package uses one feed worker on devices reporting at most 128 MiB. Before enabling filtering, deselect OISD Big and other large feeds under Settings → Feed Selection. Start with Basic and a small feed. Basic changes only the built-in groups. Leave DNS reporting off. Persistent snapshots require more than 8 MiB left over after the new file. Verify memory and DNS responses after a reload and reboot.

## Service selection in 4.6.0 RC10

Under **Blocked Services → Schedules**, choose an app or website. The panel follows your choice and starts hidden. All 145 services support DNS-based schedules. Only Telegram has Enhanced and Strict in this build. For custom domains use **Blocked Services → Blocklist** for DNS filtering.

Choose days and times or 24 Hours, then **Add schedule → Save changes**. Remove existing schedules directly from the list and save. Removing the last schedule for the selected service clears its panel unless a manual block remains. Disable a manual block separately in **Services**.

The displayed schedule is the editable list. DNS schedule status comes from the most recently applied router state. While the panel is open and visible it refreshes automatically every 10 seconds. A saved schedule does not guarantee that an app cannot connect through a proxy or a direct IP address.

[RC4 mobile screenshot using Hornet CSS and simulated router data](preview-schedules-rc4.png)

## TikTok Video + LIVE

Open **Blocked Services → Services → Auto Learn IPs → TikTok**. Choose **TikTok Video + LIVE IP filter** and confirm. This separate option starts off and does not require a learning period or dnsmasq nftset. Use the normal TikTok switch or schedule. When blocked, all routed clients are subject to the filter. The router queries 13 fixed hostnames via WAN DNS from /tmp/resolv.conf.d/resolv.conf.auto or /tmp/resolv.conf.auto, retrying a second resolver if the first yields no usable addresses, potentially outside your usual encrypted DNS path. Shared IPs can affect unrelated sites. Turn off the option to remove these IP rules.

The TikTok panel shows learned rule readiness separately from video resolver results and matching packet drops. A zero count cannot confirm playback is blocked. If the rule is missing, check the panel and run `cat /var/run/hornet-video/status` and `nft list chain inet hornet_video clients`.

For a read-only test, connect over IPv4 SSH from the same phone playing a fresh stream and run `/usr/libexec/hornet-video check`. The two drop counters cover all routed devices. Tracked flow counts cover only the SSH source IPv4 address. HW and SW count matching offloaded entries. Destinations may be shared. Other port 443 flows include all apps and cannot identify TikTok. If flow data is unavailable the rule counters are still useful.

After upgrading from RC9, reload Adblock once when idle. Use `/usr/libexec/hornet-video status` to check the manual selection, watcher heartbeat, latest invocation, address counts and packet counters. The DNS apply path now also runs video filtering directly. If the watcher is offline the initial rules can still load, but periodic refresh and schedules need a working watcher.

The clock checks roughly every 15 seconds. Successful answers replace the dedicated nftables sets every ten minutes and expire after fifteen minutes. Check with `nft list table inet hornet_video`. Drops count matching packets since the last rebuild. A missing table can indicate no current block, no WAN DNS answers or missing nft support. Different CDN addresses, cached content, offloaded connections, proxies, VPNs and mobile data can still allow playback. Test fresh streams on Wi-Fi alone. Tests use simulated firewall and resolver responses.

Only changed services show Pending during a save. While waiting, Services checks about every two seconds for up to a minute, then returns to normal polling. DNS reloads are still router-wide.

## Auto Learn IPs in Services

Open **Blocked Services → Services → Auto Learn IPs**. Select one service first and turn on learning while allowed. Confirm to save the selected preference in place. The panel stays open while Adblock reloads. Then use its normal Services switch to block DNS and learned addresses. Turning that switch off leaves active schedules in effect. The Telegram entry offers its own modes. The “All except Telegram” option changes all 144 learning preferences together and may require substantial memory. Avoid this on small routers.

Status refreshes every ten seconds while Services is visible. For learned IP rules, drops count forwarded packets dropped by the current IPv4 and IPv6 rules, including replies. Counters reset when rules are rebuilt. Zero can mean empty address sets, a successful DNS block or no matching traffic. The header count tracks manual selections.

## Alternative control in Schedules

Under **Blocked Services → Schedules**, choose any of the 144 non-Telegram services, check **Learn IPs** and save. No schedule is required. This affects manual and scheduled blocks for all routed clients. Telegram uses its own modes below. Custom Blocklist entries use DNS only.

Use dnsmasq with nftset support and nftables. Check with `dnsmasq --version` and `command -v nft`. Use **Settings → General Settings → Force Local DNS** for LAN port 53 if appropriate. This does not intercept encrypted DNS. While the app is allowed, open it on a test client using router DNS. Check `nft list set inet hornet_services v4_tiktok` and the corresponding v6 set for learned addresses. Re-enable the block and check `nft list chain inet hornet_services clients` for counters. Test with previously unseen videos and live streams after restarting the app on Wi-Fi only.

Shared IPs can affect unrelated services even when a domain is allowlisted. Disable Learn IPs and save if affected. Sets are temporary (one hour, up to 1024 addresses per family per service) and start empty after reboot. Blocked DNS replies cannot teach new addresses. Rules loaded means configuration applied, not verified denial. Private DNS, VPNs, direct addresses, cached media, unlisted hosts and offloaded flows can bypass these controls. Test using `sh tests/ipguard.sh` after building.

## Telegram firewall

**Before upgrading** — A current Telegram block (manual or scheduled) now defaults to Enhanced on all devices routed through this router. This also affects sites and services hosted on the same prefixes. To retain DNS-only behavior before installation, run `uci set adblock.global.adb_telegram=standard && uci commit adblock` after saving any pending Adblock edits. Other services require explicit opt-in for IP learning.

Under **Blocked Services → Schedules → Telegram → Blocking Mode**, pick a mode and save. The setting applies to manual blocks too.

- Standard uses DNS only.
- Enhanced also uses nftables to drop forwarded traffic to and from the [published Telegram networks](https://core.telegram.org/resources/cidr.txt). The list is bundled with this build. Check the automatic status after saving.
- Strict adds a best-effort attempt to remove matching destination flows using the optional conntrack command on activation. This can affect matching router-originated sessions. Without conntrack the IP rules still work. Offloaded sessions may persist.

For full days, replace an old 00:00–23:59 rule with a **24 Hours** rule for the desired days, then Add schedule and Save changes. A manual block still applies after the schedule ends. Firewall checks run approximately every 15 seconds. DNS refresh can take longer.

### Hardware verification

The automated firewall tests use stubs. Native kernel enforcement and offload behavior are unverified. Test on a noncritical router. Check a new Telegram message with mobile data, proxies and VPN off. Reconnect Wi-Fi and look for increasing drop counters with `nft list table inet hornet_telegram`. Notifications through Google push, proxies and other routes can still work. Confirm that removing all Telegram rules restores access and the table disappears. Verify again after reboot.

To revert IP blocking choose Standard and save. If LuCI is inaccessible, run `uci set adblock.global.adb_telegram=standard && uci commit adblock && /usr/libexec/hornet-telegram clear`. This keeps DNS selection intact.

## New in 4.6.0 RC2

The active Blocked Services tab stays gold after tapping. Selected schedule days show a check mark on gold. Dark buttons with hollow circles are unselected. Saved rules list the service, days and time next to a single-line Remove button.

[RC4 mobile screenshot from a simulated LuCI session with Hornet CSS](preview-schedules-rc2.png)

Select a service, tap the days, set the times, then choose **Add schedule** and **Save changes**. A new draft starts with Sunday through Thursday selected. Saved rules are listed below it. Sign out and reopen LuCI after upgrading to refresh cached scripts.

## New in 4.6.0 RC1

Overview actions from left to right are Reload, Domain Checker, Notifications and Settings. The shield reflects service health. A dot on the bell indicates a warning. Performance Mode and reduced motion disable the animated statistics and shield pulse.

### Router checks before stable release

1. Back up your configuration. Upgrade from 4.5.5, sign out and refresh LuCI. Check that your domain lists, profile and power state are preserved.
2. Reboot with WAN disconnected and known snapshots. Verify restored feeds. Reconnect and check that retry updates them without a manual reload.
3. Check a known blocked domain and an allowed domain. Verify the actual DNS responses from a client.
4. Test a short scheduled block with the router clock synchronized. Check start and end, then remove the test rule and verify that manual rules remain.
5. Verify OFF and ON, the profile selector and Performance Mode in both themes.

## Features introduced in 4.5.5

- Overview shows feed sizes before deduplication and a shield for service health. Notifications show recent applied lists from this boot. Counts are list entries, not DNS requests.
- More → Domain Checker compares exact local entries with active blocklist matches, including parent domains. A missed match does not guarantee access.
- Blocked Services → Schedules adds service blocks to existing manual selections. Select the start days in router time. For 22:00–07:00, the block ends the following morning. Remove a row and save to cancel it. Schedule changes require an enabled service and can be delayed by a busy service, DNS reload or connectivity. Verify the router clock first.
- General Settings offers optional 6, 12 or 24 hour refresh and Overview notifications. The preferences file covers recovery switches, retry and refresh intervals and notifications only. Save other pending edits before importing.
- Smart Protection keeps a readable matching feed if a candidate drops at least 80% from 1,000 or more entries. Guarded retries wait 30 minutes. Review the source if it has intentionally shrunk.

## Testing on OpenWrt

Open **Tools → Adblock Mod → Overview** and use **Enable Adblock**. Confirm OFF to stop filtering for all devices. ON starts the saved configuration. Check the runtime status before assuming that the service is active. If OpenWrt startup is disabled, enable Adblock under System → Startup first. Editing a profile or service while OFF retains the OFF setting.

Open **Settings** beside **Blocked Services** to select General, Additional, Advanced DNS, Advanced Report, Advanced E-Mail or Feed Selection. Use **Save & Restart** when required by a setting. The selector falls back to LuCI tabs on themes with different markup. Open **More** for Domain Checker, Custom Feeds, DNS Report or Logs. Update bookmarks for these three pages.

Use the selector next to the protection status to choose Basic, Balanced or Strict. The check mark shows your selection. Entry counts reflect the saved groups for each profile. Confirm before enabling Strict. Choosing a profile while Adblock is OFF keeps filtering off.

**Overview** shows protection, feed health, recovery and advanced information. Use the main Blocked Services tab for service rules and More for DNS Report and Logs. The Controls card has been removed. The Auto recovery panel lets you save or restore feed snapshots and select a retry interval of 15, 30, 60 or 120 seconds. These snapshots do not back up router settings.

**Blocked Services** lets you search 145 services in eight categories, filter by blocked state and confirm category changes. Core controls support Malay and English. Advanced translations depend on LuCI.

After upgrading, sign out and sign in again, refresh the browser cache and check the version in Overview. If APK reports errors, check the installed version and service log before repeating installation. Validate recovery on a test router before deploying widely.

Auto Restore keeps compressed snapshots in `/etc/adblock/auto-restore`. After upgrading, use Reload once while online. Check the directory for nonempty .gz files before rebooting. The first start without a backup needs a successful download. Check free space on /etc. The service reserves 8 MiB before writing each snapshot.

At boot, matching snapshots load before the online refresh. Auto Retry checks pending sources every 30 seconds by default and periodically tries a download even when DNS probes fail. Log entries include Auto Restore and Auto Retry. A failed source may keep its last working list. Feed sizes change over time.


DNS filtering for OpenWrt with an Ads toggle, service categories, and custom domain lists in LuCI.

[Earlier interface illustration](preview.png)

*Illustration based on the package menus and features. The installed interface varies by LuCI version and theme.*

- An **Ads** toggle and categories under **Blocked Services**.
- **Allowlist**, **Blocklist**, and **Custom Feeds** to manage domains and list sources.
- **Overview**, **DNS Report**, and **Logs** for monitoring.

## Tools → Adblock Mod → Blocked Services

The four tabs are **Services**, **Allowlist**, **Blocklist** and **Schedules**. Before upgrading, back up /etc/config/adblock and /etc/adblock. On live installation the upgrade hook copies legacy manual service domains into adblock.blocklist before retiring their old entries. Existing services and profiles stay in hornet-block.selection. If a migration warning appears, check both files before editing.

Use one domain per line in a TXT file. Import previews valid additions and counts skipped duplicates, conflicts and invalid entries. Allowlist wins for an identical domain. A parent domain or another DNS filter may still affect access. Export downloads the current draft. Lists of 100,000 bytes or more are read-only in this editor. Save each list before switching tabs. Saving requests a DNS reload. If another session changed a list, refresh and review the changes first.

In **Services**, enable **Block ads**, choose a level and press **Save changes** to store it. Expand **Edit** to change website ads, mobile ad networks, ad trackers or extra domains for that profile. Reset restores the draft defaults for the selected profile. Save each profile separately. The pages automatically follow LuCI.

| Preset | Bundled entries | Coverage |
| --- | ---: | --- |
| Basic | 463 | Common advertising names |
| Balanced (new default) | 499 | Basic plus mobile networks and trackers |
| Strict | 45,923 | Entire bundled EasyList DNS subset |

Groups use name patterns, so a domain may serve several purposes. Counts exclude separate feeds, manual rules and allowlist effects. Existing enabled r8 Ads selections keep Strict coverage. Strict can interfere with apps and cannot guarantee removal of video ads served from content domains.

## Overview → Active feeds

Tap the middle tile to open or close quick feed controls. The number shows the active runtime count. Switches show a local draft of the configured feeds. The three defaults stay visible alongside extra selected or active feeds. Use **Manage All Feeds** to open Feed Selection for other lists and categories.

**Reset Default Feeds** asks before replacing the selection with AdGuard Tracking, CERT Polska and OISD Big. **Apply** saves pending Overview settings and requests a restart. Review other unsaved edits first. Feed selections apply across all three profiles.

Automatic detection prefers a running dnsmasq over idle SmartDNS. If an earlier version saved SmartDNS and your router uses dnsmasq, choose dnsmasq in Advanced DNS Settings and use Save & Restart.

## Downloads

**Version 4.6.0-rc10** Fresh installations preselect AdGuard Tracking, CERT Polska and OISD Big. Adblock remains disabled until the user enables it. Existing configurations may retain their previous feed selections.

| Format | Package version | File |
| --- | --- | --- |
| APK | `4.6.0_rc10` | [Adblock-mod-4.6.0-rc10.apk](https://raw.githubusercontent.com/H-Rifki/Adblock-mod/4c9948079d70cd2930855214a7cfd314388ac14a/dist/Adblock-mod-4.6.0-rc10.apk) |
| IPK | `4.6.0~rc10` | [Adblock-mod-4.6.0-rc10.ipk](https://raw.githubusercontent.com/H-Rifki/Adblock-mod/4c9948079d70cd2930855214a7cfd314388ac14a/dist/Adblock-mod-4.6.0-rc10.ipk) |

[All releases](https://github.com/H-Rifki/Adblock-mod/releases) · [Changelog](CHANGELOG.md)

## Install over SSH

The automatic installer below selects the native package manager. Back up your settings first.

From your computer, connect with `ssh root@192.168.1.1`. Substitute your router’s IP address if needed. Then paste this block into the router’s SSH session. Review the [test installer](https://github.com/H-Rifki/Adblock-mod/blob/dev/adblock-v4.6.0-rc10/install.sh) before running it as root.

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
    download "$d/install.sh" 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/dev/adblock-v4.6.0-rc10/install.sh'
    echo '408d9a8cd8911095e0b394ea2cd5dea8317d9745280ac155f4586a565896e3b6  '"$d/install.sh" | sha256sum -c -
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
    download 'Adblock-mod-4.6.0-rc10.ipk' 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/4c9948079d70cd2930855214a7cfd314388ac14a/dist/Adblock-mod-4.6.0-rc10.ipk'
    printf '%s  %s\n' 'b64525f13189eff11b1871a69158569a0e9c02ccffb09cacf460463e87f692fe' 'Adblock-mod-4.6.0-rc10.ipk' | sha256sum -c -
    opkg update
    opkg install "./Adblock-mod-4.6.0-rc10.ipk"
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
    download 'Adblock-mod-4.6.0-rc10.apk' 'https://raw.githubusercontent.com/H-Rifki/Adblock-mod/4c9948079d70cd2930855214a7cfd314388ac14a/dist/Adblock-mod-4.6.0-rc10.apk'
    printf '%s  %s\n' 'e9d904bbf2251c7af1be1544de4cd43e4e9dd8174fd7e75f0924271a17366151' 'Adblock-mod-4.6.0-rc10.apk' | sha256sum -c -
    apk update
    apk add --allow-untrusted "./Adblock-mod-4.6.0-rc10.apk"
)
```

The APK command allows installation of the local package after checking its checksum. Use trusted packages only. If the router cannot download from GitHub, copy the package from your computer using `scp -O PACKAGE_FILE root@192.168.1.1:/tmp/`. Then run `cd /tmp`, verify the copied package with the matching `printf ... | sha256sum -c -` command above, and run the corresponding package-manager update and local install commands only if verification succeeds. A feed refresh can still fail independently of the release download.

Open **Tools → Adblock Mod → Overview** in LuCI or check the service over SSH with `/etc/init.d/adblock status`.

[OpenWrt package manager reference](https://openwrt.org/docs/guide-user/additional-software/opkg-to-apk-cheatsheet)

## Building and testing

Run `./build.sh` from the repository root with GNU tar, gzip, curl and apk-tools 3.0.15. Use a root-mapped build environment for archive ownership, e.g. `unshare -Ur ./build.sh` where supported. Set APK to the absolute path of apk if needed. The script verifies the pinned r8 inputs and overlays src/. The original license notices remain in both packages. Check `cd dist && sha256sum -c SHA256SUMS` in a subshell. Run `sh tests/migration.sh`, `sh tests/profiles.sh`, `sh tests/dns.sh`, `python tests/feeds.py` and `python tests/ui.py` from the repo root with Chromium on PATH and Python Playwright installed.

## Publishing future releases

Before publishing, add a new `## vX.Y.Z` section at the top of [CHANGELOG.md](CHANGELOG.md). Use **Added**, **Changed**, **Fixed**, **Removed**, **Feed updates** and **Compatibility & verification** headings as applicable; omit empty categories and document only actual, verified changes. The release workflow copies that version's section into the release notes under **What's new**, while retaining other release notes.

Use a tag like `v4.6.0-rc10` and attach `Adblock-mod-4.6.0-rc10.apk`, `Adblock-mod-4.6.0-rc10.ipk` and a `SHA256SUMS` file containing both SHA-256 hashes before publishing. The [release-note workflow](https://github.com/H-Rifki/Adblock-mod/actions/workflows/release-install-note.yml) generates the version-specific automatic SSH code. If assets were uploaded after publishing, run the workflow manually with the release tag. The test installer above is release-specific; for later versions use the matching release note.
