# Chompy DL for Chrome

Lists the images and videos on a page in a side panel, so you can pick what to download.

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this `extension` folder.
4. Pin **Chompy DL** from the puzzle-piece menu, then click its icon.

Keep the folder where it is: Chrome loads the extension from it.

## Use

Click **Help** in the panel for a full guide.

- Scroll the page to add newly loaded items to the list.
- Tick items and click **Download**. Files go to `Downloads/Chompy DL/<page title>/`.
- Streamed and embedded videos have **Send to Chompy DL** and **Copy link** buttons instead.
- **Auto-scroll** scrolls the page for you. It stops at the end, after 150 steps, or when you click Stop.
- **Find full size** follows thumbnail links, up to 100 per click, and swaps in bigger copies it finds.
- Right-click and choose **Save with Chompy** to save one thing with the panel closed.
- Tick **Send with my browser login** for videos that need you to be signed in.
- **Zip** puts the ticked files into one zip in `Downloads/Chompy DL/` (up to 1 GB).
- Press play on a video to have its stream listed. Then send it to Chompy DL.
- The **Needs Chompy DL** filter shows only the videos the browser cannot download itself.

## Set up Send to Chompy DL (Mac, once)

In Terminal, type `bash `, drag `mac-helper/install.sh` into the window, and press Return.
Then quit and reopen Chrome. The first time you send a video, allow Chrome to control Terminal.
It needs `python3`, which comes with Homebrew's requirements.

## Limits

- Some sites refuse direct downloads of their files, so a download may fail or save a web page.
- Copy-protected video does not work.
- Items that appear and vanish within about a second of fast scrolling can be missed.

## Permissions

It notes the addresses of streaming playlists that pages load, and keeps them only until the browser closes.

It needs access to all sites so it can read the page you have open while the panel is showing.
It sends nothing anywhere; thumbnails are loaded from the sites they come from.
