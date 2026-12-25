#!/usr/bin/env python3
"""Generate one automatic SSH install command per complete Adblock-mod release."""
import argparse
import json
import os
from pathlib import Path
import re
import sys
import urllib.request

START = "<!-- adblock-auto-install-start -->"
END = "<!-- adblock-auto-install-end -->"

def build_note(repo, tag, hashes):
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Invalid repository")
    match = re.fullmatch(r"v(\d+\.\d+\.\d+(?:-r\d+)?)", tag)
    if not match:
        raise ValueError("Expected tag vX.Y.Z")
    version = match.group(1)
    for ext in ("ipk", "apk"):
        if not re.fullmatch(r"[a-f0-9]{64}", hashes[ext]):
            raise ValueError("Invalid SHA256")
    base = f"https://github.com/{repo}/releases/download/{tag}"
    return f"""{START}
## Automatic installation via SSH (APK / IPK)

Copy the entire block into your OpenWrt router's SSH terminal as root. It automatically chooses the native package manager, verifies the SHA-256 checksum and installs the matching package. Back up your settings first. Do not force installation if there is a package conflict. The APK is installed as a verified local unsigned package.

```sh
(
  set -e
  [ "$(id -u)" = 0 ] && [ -r /etc/openwrt_release ] || {{ echo "Run as root on OpenWrt"; exit 1; }}
  if command -v opkg >/dev/null && ! command -v apk >/dev/null; then
    pm=opkg; pkg=Adblock-mod-{version}.ipk; sum={hashes["ipk"]}
  elif command -v apk >/dev/null && ! command -v opkg >/dev/null; then
    pm=apk; pkg=Adblock-mod-{version}.apk; sum={hashes["apk"]}
  else
    echo "No unique OpenWrt package manager detected; installation stopped."; exit 1
  fi
  umask 077
  d=$(mktemp -d /tmp/adblock-install.XXXXXX)
  trap 'rm -rf "$d"' EXIT
  cd "$d"
  url="{base}/$pkg"
  curl -fL --proto '=https' --proto-redir '=https' --retry 3 --connect-timeout 15 --max-time 180 -o "$pkg" "$url" || wget -T 30 -O "$pkg" "$url"
  printf '%s  %s\\n' "$sum" "$pkg" | sha256sum -c -
  "$pm" update
  if [ "$pm" = apk ]; then apk add --allow-untrusted "./$pkg"; else opkg install "./$pkg"; fi
)
```

{END}"""

def api(repo, suffix, token, method="GET", payload=None):
    url = f"https://api.github.com/repos/{repo}/{suffix}"
    req = urllib.request.Request(url, method=method,
        headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
                 "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Adblock-mod-release-note"},
        data=None if payload is None else json.dumps(payload).encode())
    if payload is not None:
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)

CHANGELOG_START = "<!-- adblock-changelog-start -->"
CHANGELOG_END = "<!-- adblock-changelog-end -->"

def changelog_note(tag, text):
    """Extract the matching version only, never invent release changes."""
    headings = list(re.finditer(r"^##[ \t]+([^\n]+)$", text, re.M))
    for i, heading in enumerate(headings):
        if re.match(re.escape(tag) + r"(?:$|[ \t])", heading.group(1).strip()):
            end = headings[i + 1].start() if i + 1 < len(headings) else len(text)
            section = text[heading.end():end].strip()
            if section:
                return f"{CHANGELOG_START}\n## What's new in {tag}\n\n{section}\n\n{CHANGELOG_END}"
    return None

def upsert_section(body, note, start, end, prepend=False):
    if start in body or end in body:
        if body.count(start) != 1 or body.count(end) != 1 or body.index(start) > body.index(end):
            raise ValueError("Invalid existing note markers")
        return body[:body.index(start)] + note + body[body.index(end)+len(end):]
    return note + "\n\n" + body if prepend else body.rstrip() + "\n\n" + note

def update_note(repo, tag, token):
    match = re.fullmatch(r"v(\d+\.\d+\.\d+(?:-r\d+)?)", tag)
    if not match:
        print(f"Skipping nonstandard release tag {tag}")
        return
    version = match.group(1)
    release = api(repo, "releases/tags/" + tag, token)
    if release.get("draft"):
        print("Skipping draft")
        return
    assets = {a["name"]: a for a in release["assets"]}
    names = {ext: f"Adblock-mod-{version}.{ext}" for ext in ("apk", "ipk")}
    if not all(n in assets for n in [*names.values(), "SHA256SUMS"]):
        raise ValueError("Upload APK, IPK and SHA256SUMS before running this workflow")
    # Fetch public manifest without forwarding credentials to the asset host.
    url = f"https://github.com/{repo}/releases/download/{tag}/SHA256SUMS"
    with urllib.request.urlopen(url, timeout=30) as res:
        manifest = res.read(65537)
    if len(manifest) > 65536:
        raise ValueError("Manifest unexpectedly large")
    hashes = {}
    for ext, name in names.items():
        rows = re.findall(r"^([a-fA-F0-9]{64}) [ *]" + re.escape(name) + r"$", manifest.decode(), re.M)
        if len(rows) != 1:
            raise ValueError(f"Missing or duplicate checksum for {name}")
        hashes[ext] = rows[0].lower()
        digest = assets[name].get("digest")
        if digest and digest != "sha256:" + hashes[ext]:
            raise ValueError(f"Asset digest mismatch: {name}")
    note = build_note(repo, tag, hashes)
    body = release.get("body") or ""
    newbody = upsert_section(body, note, START, END, prepend=True)
    changelog = Path(__file__).resolve().parents[2] / "CHANGELOG.md"
    changes = changelog_note(tag, changelog.read_text(encoding="utf-8"))
    if changes:
        newbody = upsert_section(newbody, changes, CHANGELOG_START, CHANGELOG_END)
    else:
        print("No matching changelog section; add it before publishing or rerun the workflow.")
    if newbody != body:
        api(repo, "releases/" + str(release["id"]), token, "PATCH", {"body": newbody})
        print("Updated automatic installation note")
    else:
        print("Release note already current")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--ipk")
    parser.add_argument("--apk")
    args = parser.parse_args()
    if args.ipk and args.apk:
        print(build_note(args.repo, args.tag, {"ipk": args.ipk, "apk": args.apk}))
    else:
        update_note(args.repo, args.tag, os.environ["GITHUB_TOKEN"])
