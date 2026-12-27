#!/usr/bin/python3
"""Receives a video link from the Chompy DL extension and runs yt-dlp in Terminal.

Chrome only lets the extension named in the host manifest start this program.
"""
import json
import shlex
import struct
import subprocess
import sys


def is_link(value):
    return (isinstance(value, str) and value.startswith(("http://", "https://"))
            and value.isprintable() and " " not in value)


def command_for(message):
    url = message.get("url")
    if not is_link(url):
        raise ValueError("That is not a web link.")
    options = "-t mp4 --no-playlist -P ~/Downloads"
    # Only these fixed names ever reach the command line.
    if message.get("cookies") in ("chrome", "brave", "edge"):
        options += " --cookies-from-browser " + message["cookies"]
    referer = message.get("referer")
    if is_link(referer) and referer != url:
        options += " --referer " + shlex.quote(referer)
    name = message.get("name")
    if isinstance(name, str) and name.isprintable():
        name = name.replace("/", " ").lstrip(". ")[:80]
        # "%" starts a placeholder in yt-dlp's output template, so double it.
        options += " -o " + shlex.quote(name.replace("%", "%%") + ".%(ext)s")
    path = ("export PATH=\"/opt/homebrew/opt/ffmpeg-full/bin:/usr/local/opt/ffmpeg-full/bin:"
            "$PATH:/opt/homebrew/bin:/usr/local/bin\"; ")
    return path + "~/Downloads/yt-dlp_macos " + options + " -- " + shlex.quote(url)


def run_in_terminal(command):
    subprocess.run(
        ["osascript",
         "-e", "on run argv",
         "-e", 'tell application "Terminal"',
         "-e", "activate",
         "-e", "do script (item 1 of argv)",
         "-e", "end tell",
         "-e", "end run",
         command],
        check=True, capture_output=True, timeout=120,
    )


def main():
    size = struct.unpack("@I", sys.stdin.buffer.read(4))[0]
    try:
        run_in_terminal(command_for(json.loads(sys.stdin.buffer.read(size))))
        reply = {"ok": True}
    except subprocess.CalledProcessError as exc:
        reply = {"ok": False, "error": exc.stderr.decode(errors="replace").strip()}
    except Exception as exc:
        reply = {"ok": False, "error": str(exc)}
    data = json.dumps(reply).encode()
    sys.stdout.buffer.write(struct.pack("@I", len(data)) + data)


if __name__ == "__main__":
    main()
