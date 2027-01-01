# Changelog

All notable release and packaging changes to **Adblock-mod** are documented here.

## v4.6.0

### Added

- 218 services in the original eight categories, browser favourites and per-category counts. Unmatched services go to Other.

### Changed

- Auto Restore and Auto Retry default to off. Saved preferences and manual recovery remain available.

### Fixed

- Align the Overview label, page footer and service watcher with the installed version. Show the installed APK manifest entry after package manager errors.

### Compatibility & verification

- Back up settings before upgrading. The OpenWrt APK is unsigned. The RC11 router test showed 15 other packages in the APK repair simulation. This release does not repair those packages.

## v4.6.0-rc11 — Service categories (development)

- Default Auto Restore and Auto Retry to off, including exported preferences. Keep explicit user settings and manual backup and restore.
- Add 73 DNS service entries and keep all eight original categories and their labels. Preserve service IDs, selections and existing domain coverage. Unmatched entries go to Other.
- Show selected counts and browser-local favourites. Confirm remote-access blocks.
- DNS coverage is partial. Some entries share domains with broader rules (Proton, Cloudflare and Apple Streaming). DNS apps and VPNs can use other endpoints.
- Run `node tests/categories.cjs path/to/merged/services.tsv` after merging the catalogue.

## v4.6.0-rc10 — Learned reply filtering and diagnostics

- Check public reply source addresses against active learned IP sets before exempting local destinations. Leave router offloading settings untouched.
- Show learned and video packet counters together. Add a read-only IPv4 SSH client check with aggregate counts only.
- Simulated DNS, firewall, conntrack, BusyBox and UI checks passed. Hardware playback is unverified. Shared addresses may affect unrelated services.

## v4.6.0-rc9 — Video filter startup

- Apply video filtering after DNS loads even if the watcher is missing. Change the watcher command on upgrade and record its heartbeat.
- Support BusyBox flock without the timeout option. Add a read-only hornet-video status command.
- Test a clean watcher start and a missing watcher with mock DNS and nftables. Hardware playback remains unverified.

## v4.6.0-rc8 — Keep Auto Learn IPs open

- Save one service preference using the existing write RPC without triggering global LuCI Apply. Keep the selected service, panel and scroll position.
- Separate IP learning readiness from TikTok Video + LIVE diagnostics. Retry another configured WAN DNS server when needed, handle numbered replies and add three hosts.
- Test preference isolation, mobile toggles, resolver fallback and errors with simulated dependencies. Playback enforcement needs on-device testing.

## v4.6.0-rc7 — Per-service status and TikTok video filtering

- Limit Pending to changed services during manual block and unblock. Preserve other states during reload.
- Add optional WAN DNS lookups and temporary bidirectional IPv4/IPv6 nftables rules for TikTok Video + LIVE. Shared addresses may affect other sites.
- Add mobile UI and simulated firewall tests. Hardware validation is pending.

## v4.6.0-rc6 — Manual service controls

- Manage automatic IP learning individually or together from Services. Change Telegram mode directly here too.
- Show scheduled blocks and live IPv4/IPv6 drop counts for learned rules.
- Test manual removal during a schedule and mobile settings changes with simulated dependencies.

## v4.6.0-rc5 — Service filtering test build

- Extend TikTok video, LIVE and delivery domains. Reuse matching feed caches when service selections change.
- Show pending and applied rules. Add optional dnsmasq nftset learning per service alongside dedicated Telegram modes.
- Test manual and scheduled expansion for 145 services and mock firewall transitions. Hardware testing remains outstanding.

## v4.6.0-rc4 — Service-specific controls

- Replaced the permanent Telegram panel with a selection-based Blocking Mode panel. Other services and custom domains use DNS filtering.
- Added automatic status refresh and separated manual blocks, draft schedules and applied DNS schedule state.
- Verified the 145 selections from the packaged catalog, removal with and without manual rules, and mobile layouts. Kernel enforcement still requires router testing.

## v4.6.0-rc3 — Telegram filtering

- Existing Telegram selections default to Enhanced for all forwarded clients. Standard retains DNS only. Strict also requests destination-specific conntrack cleanup.
- Added firewall status, periodic rule reconciliation and a 24 Hours schedule option. Existing start/end times remain unchanged.
- Tested the interface, packaged scripts and simulated firewall lifecycle. Real nftables and device validation are pending.

## v4.6.0-rc2 — Visible selections

- Isolated active tabs and schedule day buttons from the generic theme skin. Selected days show a check mark.
- Kept Remove on one line and separated service, weekdays and time in narrow layouts.
- Tested selection after focus changes, six viewport widths and simulated save/reopen. Set HORNET_CSS to a local Hornet stylesheet when running tests/ui.py to check theme integration.

## v4.6.0-rc1 — Overview polish

- Moved four labeled SVG actions into the header. Added service health icons, a warning indicator and feed counts on a separate line.
- Added animated total changes and a reload indicator with reduced motion and Performance Mode support.
- Checked mobile layouts and both package formats. Physical router validation is pending.

## v4.5.5 — Feed protection and scheduling (test build)

- Added a feed-size guard, serial processing on low-memory routers, per-feed counts and a recent update history.
- Added Domain Checker, overnight service schedules and optional periodic updates.
- Added preference transfer for recovery and update options. Kept existing profile and domain editors.
- Tested both package builds, simulated feed recovery, mobile views and schedule logic. Hardware validation is pending.

## v4.5.4 — Inline profile selector (test build)

- Replace the Overview profile card with a dropdown beside the protection status.
- Mark the selected preset and display its configured entry count. Keep custom profile selections, confirm Strict and preserve the OFF state.
- Test selection, cancellation, Escape and layout at 320, 390 and 1360 pixels with simulated LuCI data.

## v4.5.3 — Compact Overview (test build)

- Remove the Blocked Services shortcut from Protection profile and remove DNS statistics, Activity log and Controls from Overview.
- Keep Advanced information and Appearance. Use two columns on wide screens to avoid an empty column.
- Preserve the main navigation, reporting, service configuration and recovery behavior.

## v4.5.2 — Overview power switch and Settings (test build)

- Place Enable Adblock on Overview with confirmation before switching off. Preserve feeds, profiles, domain lists and service rules. A failed restart request rolls back the power option.
- Keep filtering off while editing services or profiles until explicitly enabled. The master switch controls adb_enabled. The OpenWrt startup service must be enabled.
- Move the six configuration sections to Settings, next to Blocked Services. Use the section picker on supported themes and retain native tabs as a fallback. Wait for LuCI application before reload or restart.
- Group Custom Feeds, DNS Report and Logs in More. Update Overview navigation and keep Suspend and Resume independent from persistent power.
- Tested with simulated router state, LuCI fixtures, package extraction and Chromium. Physical router validation remains pending.

## v4.5.1 — Unified domain controls (test build)

- Move Allowlist and Blocklist inside Blocked Services. Keep the router's existing domain files and migrate legacy manual service domains to the Blocklist on live installation.
- Add search, pagination, TXT import preview, export, bulk text editing, removal confirmation and checks for changes made by another session.
- Prefer Allowlist for identical manual domain entries. Check duplicates without regard to case. Show overlapping rules in both lists.
- Simplify the mobile header and use a three-column desktop editor. Add Malay labels for domain controls.
- Tested locally with simulated upgrades and LuCI in Chromium. Physical router validation is pending.

## v4.5.0 — Hornet dashboard and Blocked Services (test build)

- Overview shows feed health, protection presets, recent activity and recovery settings. DNS statistics require an existing DNS report. No capture is enabled by the dashboard.
- Added manual feed backup and restore, plus automatic recovery controls with 15, 30, 60 or 120 second retry intervals.
- Blocked Services adds category counts, a blocked-only filter and confirmation for category actions. The bundled service rules remain unchanged.
- Added responsive styling and Malay labels for key controls. Advanced settings retain LuCI translations.
- Tested with local fixtures and Chromium. Router validation is pending.

## v4.4.5 — Auto Restore and Auto Retry (test build)

### Added

- Restore compressed external feeds from /etc/adblock/auto-restore when the source settings match. Rebuild the local lists separately.
- Retry pending feeds after DNS becomes available. The worker checks every 30 seconds and tries a real download after five failed checks in case DNS probes are unreliable.
- Keep a working feed when a download fails, returns no usable rows or fails partway through a category group.

### Compatibility & verification

- Save only changed snapshots, with an 8 MiB free-space reserve. Low storage can prevent a persistent backup. Existing temporary backups from earlier versions are rebuilt.
- BusyBox simulations cover offline boot with and without snapshots, late connectivity, partial failure and damaged snapshots. Hardware testing is pending.

## v4.4.4 — Quick feed controls

### Added

- Open the middle Active feeds tile to edit the three defaults and additional selected or active feeds. Manage All Feeds opens the full Feed Selection tab.
- Reset Default Feeds asks for confirmation and selects only AdGuard Tracking, CERT Polska and OISD Big. Apply saves pending Overview settings and requests an Adblock restart.

### Fixed

- An empty runtime placeholder no longer counts as one active feed.
- Automatic DNS selection now prefers a running dnsmasq over an idle SmartDNS. Existing explicit DNS choices are preserved.

### Verification

- Verified application payloads and checksums for IPK and unsigned APK v3. Tested the mobile panel with simulated LuCI, profile persistence and DNS process combinations. Physical router testing is pending.

## v4.4.3 — Editable DNS profiles

### Added

- Basic, Balanced and Strict under Block ads. Each profile remembers four switches. Save changes activates the selected profile. Reset restores its draft defaults.
- Source overlay, package build script and tests for profiles and the mobile UI.

### Changed

- Tools → Adblock Mod follows the LuCI theme automatically. The appearance selector and its saved override are gone.
- New selections default to Balanced. Existing active r8 Ads selections retain full bundled coverage via Strict. Other configured feeds and manual blocks remain independent.
- Package versions and tags now use X.Y.Z and vX.Y.Z.

### Compatibility & verification

- IPK and unsigned APK v3 share the same application files. Tested domain generation, profile persistence, simulated reload failure and the mobile view with mocked RPC. No physical router test.

## v4.4.2-r8 — Three default feed selections

### Changed

- Fresh installations now preselect three DNS blocklist feeds: `adguard_tracking`, `certpl` and `oisd_big`.
- Adblock remains disabled by default (`adb_enabled=0`); users decide when to enable filtering.
- Existing user configurations are preserved by the package managers' normal conffile handling. Users upgrading from r7 may need to select `oisd_big` manually.
- Both APK and IPK package metadata updated to version `4.4.2-r8`; all 178 other application payload files are unchanged.

### Feed updates

| Feed ID | Purpose |
| --- | --- |
| `adguard_tracking` | Disguised tracking domains |
| `certpl` | Phishing and malicious domains |
| `oisd_big` | General advertising and tracking filtering |

### Compatibility & verification

- APK: OpenWrt with APK v3; IPK: OpenWrt with OPKG.
- APK metadata identity, payload hashes and configuration-file checksum rebuilt and validated. IPK archive, payload hashes and installation scripts verified.
- Both downloads have fresh SHA-256 checksums.
- On-device installation of this build has not yet been tested. OISD Big is a large feed; memory usage and blocked domain counts vary by router and feed updates.

## v4.4.2-r7 — APK & IPK

### Downloads

| Package | Target package manager | Architecture |
| --- | --- | --- |
| [Adblock-mod-4.4.2-r7.apk](https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.apk) | APK | noarch |
| [Adblock-mod-4.4.2-r7.ipk](https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.ipk) | OPKG | all |

### Highlights

- Unified r7 release with both APK and IPK packages.
- IPK rebuilt from the r7 APK while retaining all 179 application payload files; package metadata and installation scripts adapted for OPKG.
- One automatic SSH installation command in the [release notes](https://github.com/H-Rifki/Adblock-mod/releases/tag/v4.4.2-r7), selecting the detected package manager and matching download automatically.
- SHA-256 verification before installation, with CURL download and WGET fallback.
- Version-specific automatic installation notes for future releases via GitHub Actions.

### Adblock and LuCI features

- DNS-based ad and tracker filtering.
- Ads toggle and categorized service blocking.
- Allowlist, blocklist and custom feed editor.
- Overview, DNS report and log view.
- Theme-aware LuCI interface and Malay and Simplified Chinese translation files.

### Recommended active feed profile

The following three feeds were observed active on an Arcadyan AW1000 Ultra running OpenWrt 25.12.6 with Adblock 4.4.2-r7:

| Feed ID | Source | Purpose |
| --- | --- | --- |
| `adguard_tracking` | [AdGuard CNAME Trackers](https://github.com/AdguardTeam/cname-trackers) | Detection of disguised tracking domains |
| `certpl` | [CERT Polska](https://hole.cert.pl/) | Phishing and known malicious domains |
| `oisd_big` | [OISD Big](https://oisd.nl/) | General domain filtering, including advertising and tracking |

One observed runtime report showed **412,042 blocked domains** with these three feeds and the dnsmasq DNS backend. Counts vary with feed updates, deduplication and local settings.

All three feeds are already available in the bundled feed catalogue. The supplied package configuration selects `adguard_tracking` and `certpl` initially; Adblock is initially disabled in that configuration. Select `oisd_big` and enable Adblock to reproduce the above profile. Existing user settings may differ. This changelog documents the tested profile; it does not change package defaults.

### Verification and compatibility

- Both release package SHA-256 hashes are listed in [SHA256SUMS](https://github.com/H-Rifki/Adblock-mod/releases/download/v4.4.2-r7/SHA256SUMS).
- IPK archive structure, payload integrity and installation-script syntax verified; the published IPK was downloaded and its checksum matched the built file.
- Automatic SSH package selection tested with simulated OPKG and APK commands; ambiguous package managers and invalid checksums stop installation.
- Use only the package matching the firmware's native package manager. Resolve existing Adblock package conflicts before installing; do not force installation.
- The IPK conversion has not yet been tested by installing it on a physical router. Automatic release-note generation for future releases has not yet been verified end to end.

## v4.4.2-r5-hornet5 — Superseded

- Previous IPK build with DNS filtering, service categories and an Ads toggle.
- The old IPK download has been superseded by the r7 IPK. Use the [latest release](https://github.com/H-Rifki/Adblock-mod/releases/latest) for current downloads.
