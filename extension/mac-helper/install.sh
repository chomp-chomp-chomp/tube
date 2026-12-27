#!/bin/bash
# Lets the Chompy DL extension start downloads on this Mac. Run once: bash install.sh
set -euo pipefail

name="me.chmp.chompy_dl"
here="$(cd "$(dirname "$0")" && pwd)"
app="$HOME/Library/Application Support/Chompy DL"
tool="$HOME/Documents/yt-dlp_macos"

mkdir -p "$app" "$HOME/Documents"
# Earlier versions kept yt-dlp in Downloads.
if [ ! -e "$tool" ] && [ -e "$HOME/Downloads/yt-dlp_macos" ]; then
  mv "$HOME/Downloads/yt-dlp_macos" "$tool"
fi
cp "$here/chompy_host.py" "$app/chompy_host.py"
chmod +x "$app/chompy_host.py"
xattr -c "$app/chompy_host.py" 2>/dev/null || true

if [ ! -x "$tool" ]; then
  echo "Downloading yt-dlp..."
  curl -fL -o "$tool" https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos
  chmod +x "$tool"
fi

for browser in "Google/Chrome" "BraveSoftware/Brave-Browser" "Microsoft Edge"; do
  root="$HOME/Library/Application Support/$browser"
  [ "$browser" = "Google/Chrome" ] || [ -d "$root" ] || continue
  mkdir -p "$root/NativeMessagingHosts"
  cat > "$root/NativeMessagingHosts/$name.json" <<JSON
{
  "name": "$name",
  "description": "Chompy DL helper",
  "path": "$app/chompy_host.py",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://chkfkokkajhbbkmjncpobbfpipcfcdmp/"]
}
JSON
done

echo "Done. Quit and reopen your browser."
