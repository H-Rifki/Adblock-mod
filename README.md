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
| APK | `4.4.2-r7` | [Adblock-mod-4.4.2-r7.apk](https://github.com/Zairifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.apk) |
| IPK | `4.4.2-r5-hornet5` | [Adblock-mod_4.4.2-r5-all.ipk](https://github.com/Zairifki/Adblock-mod/releases/download/v4.4.2-r5-hornet5/Adblock-mod_4.4.2-r5-all.ipk) |

[All releases](https://github.com/Zairifki/Adblock-mod/releases) · [Changelog](CHANGELOG.md)

## Install over SSH

From your computer, connect with `ssh root@192.168.1.1`. Substitute your router’s IP address if needed. Then paste this command into the router’s SSH session.

```sh
( installer=$(mktemp /tmp/Adblock-mod-install.XXXXXX) && trap 'rm -f "$installer"' EXIT && wget -O "$installer" https://raw.githubusercontent.com/Zairifki/Adblock-mod/main/install.sh && sh "$installer" )
```

The [installer](install.sh) detects the package manager supplied by your firmware, uses **IPK with `opkg`** or **APK with `apk`**, verifies the release SHA-256 checksum, refreshes the configured package feeds, and installs the package. If both managers are present, download `install.sh` and run it with the firmware’s native manager as the argument, for example `sh install.sh opkg`.

**Requirements** LuCI, RPCD, and package feeds that provide dependencies including `jshn`, `jsonfilter`, `coreutils-sort` and `gawk`. This package declares conflicts with `adblock` and `luci-app-adblock`. If either is installed, review your configuration and resolve the conflict before switching packages. Compatibility depends on the firmware, LuCI version, and available dependencies. Installation on a router has yet to be tested.

### Manual installation with opkg

```sh
cd /tmp &&
wget -O 'Adblock-mod_4.4.2-r5-all.ipk' 'https://github.com/Zairifki/Adblock-mod/releases/download/v4.4.2-r5-hornet5/Adblock-mod_4.4.2-r5-all.ipk' &&
printf '%s  %s\n' 'cdb9a8f1921b542f28845afc6f2178737ba3319db17abc596d867cdbe0cd6952' 'Adblock-mod_4.4.2-r5-all.ipk' | sha256sum -c - &&
opkg update &&
opkg install "./Adblock-mod_4.4.2-r5-all.ipk"
```

### Manual installation with apk

```sh
cd /tmp &&
wget -O 'Adblock-mod-4.4.2-r7.apk' 'https://github.com/Zairifki/Adblock-mod/releases/download/v4.4.2-r7/Adblock-mod-4.4.2-r7.apk' &&
printf '%s  %s\n' '2fc7d0e81bd962953f56b166fb6545cce3837f84d007dc47502955e65c897652' 'Adblock-mod-4.4.2-r7.apk' | sha256sum -c - &&
apk update &&
apk add --allow-untrusted "./Adblock-mod-4.4.2-r7.apk"
```

The APK command allows installation of the local package after checking its checksum. Use trusted packages only. If the router cannot download from GitHub, copy the package from your computer using `scp -O PACKAGE_FILE root@192.168.1.1:/tmp/`. Then run `cd /tmp`, skip the `wget` line, and run the same checksum and installation commands.

Open **Tools → Adblock → Overview** in LuCI or check the service over SSH with `/etc/init.d/adblock status`.

[OpenWrt package manager reference](https://openwrt.org/docs/guide-user/additional-software/opkg-to-apk-cheatsheet)
