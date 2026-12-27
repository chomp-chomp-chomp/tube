# Chompy DL for Mac

Download videos, and convert, shrink or subtitle video files.

## Set up (once)

1. Install [Homebrew](https://brew.sh) and follow its "Next steps".
2. In Terminal, run `brew install ffmpeg-full deno`.
3. Double-click `Chompy DL.applescript` to open it in Script Editor.
4. Choose **File > Export**, set **File Format** to **Application**, name it `Chompy DL` and save it to Applications.
5. Optional icon: copy the icon image in Preview, select the app in Finder, press **Cmd-I**, click the small icon at the top left and press **Cmd-V**.

The app uses `yt-dlp_macos` in your Documents folder. It moves an older copy there from Downloads, or downloads it if missing. Don't delete it.

## Version

The app's version shows at the top of its menu window, for example **Chompy DL 1.0**. **Update the downloader** also prints it in Terminal, with the yt-dlp version before and after. yt-dlp's version is a date, and updating it doesn't change the app's version.

## What's in the menu

| Choice | What it does |
|---|---|
| Download a video | Downloads a link. A copied link is filled in for you. |
| Pick videos from a link | Lists the videos at a link so you can choose. Hold **Cmd** to pick several. |
| Download using my Chrome login | For videos that need you to be signed in. |
| Show video info | Size, length, resolution, frame rate, audio and subtitle tracks. |
| Make videos smaller | 1080p, 720p, 480p, or same resolution with more compression. Takes several files. |
| Convert videos to MP4 | For MKV, MOV, WebM and others. Takes several files. |
| Convert and burn a subtitle file | Adds an `.srt`, `.ass` or `.vtt` file permanently to the picture. |
| Burn in subtitles already inside a video | The same, for a track already in the file. |
| Update the downloader | Updates yt-dlp. |

## Size and speed

| Speed | What to expect |
|---|---|
| Normal | Slowest, smallest file |
| Fast | A bit quicker |
| Very Fast | Much quicker, with some trade-off in size or quality |
| Hardware (quickest) | Uses the Mac's video chip. Usually a bigger file for the same quality. |

A smaller output size is also faster. The app never upscales. To shrink a video, do it in one step; converting twice takes longer and loses quality.

## Where files go

- Downloads go to your **Downloads** folder.
- New versions of your own files are saved next to the originals, which are not changed:
  - `Title (conv mkv 720p cdl).mp4`: converted from MKV
  - `Title (comp 720p cdl).mp4`: made smaller or compressed
  - `Title (subs 720p cdl).mp4`: subtitles burned in

  The resolution is that of the new file.

## Progress

Converting, shrinking and subtitles show a progress window with percent, time elapsed and estimated time left. **Stop** cancels and removes the unfinished file. Downloads run in Terminal, which shows their progress.

## If something goes wrong

- **A download that used to work fails:** choose **Update the downloader**.
- **It asks you to sign in or confirm your age:** use **Download using my Chrome login**.
- **"the new file already exists":** rename or move the earlier result.
- **Subtitle errors about a missing filter:** run `brew install ffmpeg-full`.
- **No notification:** allow notifications for Script Editor or Chompy DL in System Settings > Notifications.
- **Copy-protected video** (Netflix and similar) does not work.

## Updating the app

Open the new `.applescript` file and export it over the old app, then add the icon again.
