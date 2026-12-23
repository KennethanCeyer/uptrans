#!/bin/sh
# Install uptrans onto PATH (downloads SHA-256 verified prebuilt binary first, falls back to building from source).
set -eu

REPO="${UPTRANS_REPO:-KennethanCeyer/uptrans}"
INSTALL_DIR="${UPTRANS_INSTALL_DIR:-$HOME/.local/bin}"
VERSION="${UPTRANS_VERSION:-latest}"
FROM_SOURCE=0

for arg in "$@"; do
    case "$arg" in
        --from-source) FROM_SOURCE=1 ;;
        --version=*) VERSION="${arg#--version=}" ;;
    esac
done

fetch_file() {
    if command -v curl >/dev/null 2>&1; then curl -fsSL "$1" -o "$2"
    elif command -v wget >/dev/null 2>&1; then wget -qO "$2" "$1"
    else return 1; fi
}

fetch_text() {
    if command -v curl >/dev/null 2>&1; then curl -fsSL -H 'Accept: application/vnd.github+json' -H 'User-Agent: uptrans-install' "$1"
    elif command -v wget >/dev/null 2>&1; then wget -qO- --header='Accept: application/vnd.github+json' --header='User-Agent: uptrans-install' "$1"
    else return 1; fi
}

sha256_of() {
    if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'
    elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print $1}'
    else return 1; fi
}

detect_asset() {
    os=$(uname -s | tr '[:upper:]' '[:lower:]')
    arch=$(uname -m)
    case "$arch" in
        x86_64|amd64) arch="x86_64" ;;
        aarch64|arm64) arch="aarch64" ;;
    esac
    printf 'uptrans-%s-%s' "$os" "$arch"
}

resolve_tag() {
    if [ "$VERSION" != "latest" ]; then
        case "$VERSION" in
            v*) printf '%s' "$VERSION" ;;
            *) printf 'v%s' "$VERSION" ;;
        esac
        return 0
    fi
    tag=$(fetch_text "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null \
        | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 || true)
    if [ -n "$tag" ]; then
        printf '%s' "$tag"
    else
        printf 'v0.3.0'
    fi
}

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT
mkdir -p "$INSTALL_DIR"

installed=0
if [ "$FROM_SOURCE" -eq 0 ]; then
    tag=$(resolve_tag)
    asset=$(detect_asset)
    base_url="https://github.com/$REPO/releases/download/$tag"
    if fetch_file "$base_url/$asset" "$TMP_DIR/uptrans" 2>/dev/null; then
        if fetch_file "$base_url/SHA256SUMS.txt" "$TMP_DIR/SHA256SUMS.txt" 2>/dev/null; then
            expected=$(awk -v f="$asset" '$2 == f {print $1; exit}' "$TMP_DIR/SHA256SUMS.txt")
            if [ -n "$expected" ]; then
                actual=$(sha256_of "$TMP_DIR/uptrans" || true)
                if [ -n "$actual" ] && [ "$actual" != "$expected" ]; then
                    echo "error: SHA-256 mismatch for $asset" >&2
                    exit 1
                fi
            fi
        fi
        chmod +x "$TMP_DIR/uptrans"
        mv "$TMP_DIR/uptrans" "$INSTALL_DIR/uptrans"
        installed=1
        echo "Installed uptrans ($tag) to $INSTALL_DIR/uptrans"
    fi
fi

if [ "$installed" -eq 0 ]; then
    if ! command -v up >/dev/null 2>&1; then
        echo "error: no prebuilt binary for $(detect_asset) and 'up' compiler not found." >&2
        echo "Install up first: https://uplang.dev/install" >&2
        exit 1
    fi
    echo "No prebuilt binary for $(detect_asset); building uptrans from source..."
    git clone --depth 1 --branch "${UP_REF:-v0.5.0}" "https://github.com/KennethanCeyer/up.git" "$TMP_DIR/up"
    git clone --depth 1 "https://github.com/KennethanCeyer/upx.git" "$TMP_DIR/upx"
    git clone --depth 1 "https://github.com/$REPO.git" "$TMP_DIR/uptrans"
    (
        cd "$TMP_DIR/uptrans"
        UP_PATH="src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:$TMP_DIR/upx/src:$TMP_DIR/up/src" \
            up build -O3 -o "$INSTALL_DIR/uptrans" src/main.up
    )
    chmod +x "$INSTALL_DIR/uptrans"
    echo "Built and installed uptrans to $INSTALL_DIR/uptrans"
fi

case ":${PATH:-}:" in
    *":$INSTALL_DIR:"*) ;;
    *) echo "Add $INSTALL_DIR to your PATH to run 'uptrans' directly." ;;
esac
