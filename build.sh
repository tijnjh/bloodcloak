#!/bin/sh
# build ./bloodcloak. needs blood 0.0.26, python3 and, for the first build, curl
set -eu
cd "$(dirname "$0")"

HLS_VERSION=1.7.5
HLS_MD5=fa6dc476b0e1ed21dde6c6b81a1f4499
hls=static/external/hls.min.js
if [ ! -f "$hls" ]; then
    curl -fsSL -o "$hls.part" "https://cdn.jsdelivr.net/npm/hls.js@$HLS_VERSION/dist/hls.min.js"
    echo "$HLS_MD5  $hls.part" | md5sum -c - >/dev/null
    mv "$hls.part" "$hls"
fi

# COMMIT and REPO from the environment win. without them and without a git repository: "unknown"
commit=${COMMIT:-$(git rev-parse --short HEAD 2>/dev/null || echo unknown)}
repo=${REPO:-$(git remote get-url origin 2>/dev/null || echo unknown)}
cat > lib/cfg/build_info.blood <<EOF
namespace cfg

// written by build.sh
pub const COMMIT: str = "$commit"
pub const REPO: str = "$repo"
EOF

python3 tools/embed.py static > lib/static_files/data.blood

PATH="$HOME/.blood/bin:$PATH" blood build -o ./bloodcloak
