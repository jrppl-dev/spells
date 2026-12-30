#!/usr/bin/env bash
set -euo pipefail

version=v0.3.0
target="$HOME/.local/bin"

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) build=aarch64-macos-stealth checksum=b1c2d6c0015020f18c755df8d26cd2cf6f1daa58b3d64a1a0913057122c585f5 ;;
  Darwin-x86_64) build=x86_64-macos-stealth checksum=79c75c159ea1dbcd426916810562ef71350ee19c631b2f5de7d2fc135cdbf227 ;;
  Linux-x86_64) build=x86_64-linux-stealth checksum=193a552e1a50cdc440bd126d6c1aaa71126b11cb4395bd3b579daa81b320f2a0 ;;
  Linux-aarch64) build=aarch64-linux-stealth checksum=7822fc44dbc4767d84eafbf1055cafa6f5d69c5a218177c978581211339ad122 ;;
  *) echo "Obscura install: this script supports macOS and Linux only." >&2; exit 1 ;;
esac

download=$(mktemp -d)
trap 'rm -rf "$download"' EXIT
curl -fsSL -o "$download/obscura.tar.gz" "https://github.com/h4ckf0r0day/obscura/releases/download/$version/obscura-$build.tar.gz"

if command -v sha256sum >/dev/null; then hash=(sha256sum); else hash=(shasum -a 256); fi
echo "$checksum  $download/obscura.tar.gz" | "${hash[@]}" -c - >/dev/null || { echo "Obscura install: the download does not match the expected checksum. Nothing was installed." >&2; exit 1; }

tar -xzf "$download/obscura.tar.gz" -C "$download" obscura
mkdir -p "$target"
install -m 755 "$download/obscura" "$target/obscura"
"$target/obscura" --version
