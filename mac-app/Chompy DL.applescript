-- Chompy DL for Mac. Open in Script Editor, then File > Export > Application.

set menuItems to {"Download a video", "Pick videos from a link", "Download using my Chrome login", "Show video info", "Make videos smaller", "Convert videos to MP4", "Convert and burn a subtitle file", "Burn in subtitles already inside a video", "Update the downloader"}
set picked to choose from list menuItems with title "Chompy DL" with prompt "What do you want to do?" default items {"Download a video"}
if picked is false then return
set choice to item 1 of picked

set toolPath to "~/Documents/yt-dlp_macos"
set setupCmd to "export PATH=\"/opt/homebrew/opt/ffmpeg-full/bin:/usr/local/opt/ffmpeg-full/bin:$PATH:/opt/homebrew/bin:/usr/local/bin\"; "
set installCmd to "[ -x " & toolPath & " ] || mv ~/Downloads/yt-dlp_macos " & toolPath & " 2>/dev/null || { curl -fL -o " & toolPath & " https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos && chmod +x " & toolPath & "; }; "
set evenSize to "scale=trunc(iw/2)*2:trunc(ih/2)*2"
set encodeOptions to " -pix_fmt yuv420p -c:a aac "
-- $f is the input, $o the output and $p the progress file. caffeinate stops the Mac sleeping.
set ffStart to "caffeinate -i ffmpeg -nostdin -n -nostats -progress \"$p\" -i \"$f\""

if choice is "Show video info" then
	pickVideo(setupCmd)
	return
else if choice is "Make videos smaller" then
	set videoFiles to pickVideos(setupCmd)
	set sizePick to choose from list {"1080p", "720p", "480p", "Same resolution, more compressed"} with prompt "How small?" default items {"720p"}
	if sizePick is false then return
	set sizeName to item 1 of sizePick
	if sizeName is "Same resolution, more compressed" then
		set sizeFilter to evenSize
		set nameSuffix to " (compressed {p}p CDL)"
	else
		set sizeFilter to shrinkFilter(sizeName)
		set nameSuffix to " " & sizeName
	end if
	set videoCodec to askSpeed("26", "50", "2500k")
	if videoCodec is "" then return
	set jobCmd to ffStart & " -vf \"" & sizeFilter & "\" " & videoCodec & " -pix_fmt yuv420p -c:a aac -b:a 128k \"$o\""
	runJobs(setupCmd, videoFiles, nameSuffix, jobCmd)
	return
else if choice is "Convert videos to MP4" then
	set videoFiles to pickVideos(setupCmd)
	set videoCodec to askSpeed("20", "65", "6000k")
	if videoCodec is "" then return
	set jobCmd to ffStart & " -vf \"" & evenSize & "\" " & videoCodec & encodeOptions & "\"$o\""
	runJobs(setupCmd, videoFiles, " converted ({ext})", jobCmd)
	return
else if choice is "Convert and burn a subtitle file" then
	set videoFile to pickVideo(setupCmd)
	set subFile to POSIX path of (choose file with prompt "Choose the subtitle file")
	set sizeFilter to askOutputSize(evenSize)
	if sizeFilter is "" then return
	set videoCodec to askSpeed("20", "65", "6000k")
	if videoCodec is "" then return
	-- Resizing comes first, so the text is drawn sharply at the final size.
	set jobCmd to "s=" & quoted form of subFile & "; d=$(mktemp -d) && cp \"$s\" \"$d/subs.${s##*.}\" && cd \"$d\" && " & ffStart & " -vf \"" & sizeFilter & ",subtitles=subs.${s##*.}\" " & videoCodec & encodeOptions & "\"$o\""
	runJobs(setupCmd, {videoFile}, subsSuffix(setupCmd, videoFile, sizeFilter), jobCmd)
	return
else if choice is "Burn in subtitles already inside a video" then
	set videoFile to pickVideo(setupCmd)
	set trackText to do shell script setupCmd & "ffprobe -v error -select_streams s -show_entries stream=codec_name:stream_tags=language,title -of csv=p=0 " & quoted form of videoFile & " | awk '{print NR\": \"$0}'"
	if trackText is "" then
		display alert "That video has no subtitle tracks inside it."
		return
	end if
	set trackList to paragraphs of trackText
	set chosenTrack to item 1 of trackList
	if (count of trackList) > 1 then
		set pickedList to choose from list trackList with prompt "Which subtitles?"
		if pickedList is false then return
		set chosenTrack to item 1 of pickedList
	end if
	set trackNumber to ((text 1 thru ((offset of ":" in chosenTrack) - 1) of chosenTrack) as integer) - 1
	set sizeFilter to askOutputSize(evenSize)
	if sizeFilter is "" then return
	set videoCodec to askSpeed("20", "65", "6000k")
	if videoCodec is "" then return
	set outputOptions to " " & videoCodec & encodeOptions & "\"$o\""
	if chosenTrack contains "pgs" or chosenTrack contains "dvd_sub" or chosenTrack contains "dvb_sub" or chosenTrack contains "xsub" then
		-- picture-based subtitles are laid on top of the video, then both are resized
		set jobCmd to ffStart & " -filter_complex \"[0:v:0][0:s:" & trackNumber & "]overlay," & sizeFilter & "[v]\" -map \"[v]\" -map \"0:a:0?\"" & outputOptions
	else
		set jobCmd to "d=$(mktemp -d) && ln -s \"$f\" \"$d/in\" && cd \"$d\" && " & ffStart & " -vf \"subtitles=in:si=" & trackNumber & "," & sizeFilter & "\"" & outputOptions
	end if
	runJobs(setupCmd, {videoFile}, subsSuffix(setupCmd, videoFile, sizeFilter), jobCmd)
	return
else if choice is "Update the downloader" then
	set runCmd to toolPath & " -U"
else if choice is "Pick videos from a link" then
	set videoLink to askForLink()
	if videoLink is "" then return
	display notification "Looking for videos…" with title "Chompy DL"
	set listFormat to "%(playlist_index|1)s) %(title,url)s  %(duration_string|)s"
	try
		with timeout of 600 seconds
			set listing to do shell script setupCmd & installCmd & toolPath & " --flat-playlist --no-warnings --print " & quoted form of listFormat & " " & quoted form of videoLink
		end timeout
	on error errText
		display alert "Couldn't list the videos" message errText
		return
	end try
	if listing is "" then
		display alert "No videos found at that link."
		return
	end if
	set answer to choose from list (paragraphs of listing) with title "Chompy DL" with prompt "Pick videos (hold ⌘ to choose several):" with multiple selections allowed
	if answer is false then return
	set pickedNumbers to {}
	repeat with entry in answer
		set entryText to entry as text
		set end of pickedNumbers to text 1 thru ((offset of ")" in entryText) - 1) of entryText
	end repeat
	set AppleScript's text item delimiters to ","
	set wanted to pickedNumbers as text
	set AppleScript's text item delimiters to ""
	set runCmd to toolPath & " -t mp4 --playlist-items " & wanted & " -P ~/Downloads " & quoted form of videoLink
else
	set videoLink to askForLink()
	if videoLink is "" then return
	set cookieOption to ""
	if choice is "Download using my Chrome login" then set cookieOption to " --cookies-from-browser chrome"
	set runCmd to toolPath & " -t mp4" & cookieOption & " -P ~/Downloads " & quoted form of videoLink
end if

-- A notification when the job ends, whether or not it worked.
set doneCmd to "osascript -e 'display notification \"Finished\" with title \"Chompy DL\" sound name \"Glass\"'"
set failCmd to "osascript -e 'display notification \"Something failed. See the Terminal window.\" with title \"Chompy DL\" sound name \"Basso\"'"

tell application "Terminal"
	activate
	do script setupCmd & installCmd & "{ " & runCmd & "; } && " & doneCmd & " || " & failCmd
end tell

on askForLink()
	set startText to ""
	try
		set clipText to (the clipboard as text)
		if clipText starts with "http" then set startText to clipText
	end try
	set videoLink to text returned of (display dialog "Paste the video link:" default answer startText with title "Chompy DL")
	if videoLink does not start with "http" then
		display alert "That doesn't look like a link."
		return ""
	end if
	return videoLink
end askForLink

on shrinkFilter(sizeName)
	set n to text 1 thru -2 of sizeName
	return "scale='if(gt(iw,ih),-2,min(" & n & ",iw))':'if(gt(iw,ih),min(" & n & ",ih),-2)'"
end shrinkFilter

on askOutputSize(evenSize)
	set sizePick to choose from list {"Keep original size", "1080p", "720p", "480p"} with prompt "Output size? Smaller is faster." default items {"Keep original size"}
	if sizePick is false then return ""
	if item 1 of sizePick is "Keep original size" then return evenSize
	return shrinkFilter(item 1 of sizePick)
end askOutputSize

-- Returns the ffmpeg video settings for the chosen speed, or "" if cancelled.
-- " (subs 720p CDL)": the number is the shorter side of the new video.
on subsSuffix(setupCmd, videoFile, sizeFilter)
	set shortSide to (do shell script setupCmd & "ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 " & quoted form of videoFile & " | awk -F, 'NR==1 {print ($1<$2)?$1:$2}'") as integer
	repeat with target in {1080, 720, 480}
		if sizeFilter contains ("min(" & target & ",") and shortSide > target then set shortSide to target as integer
	end repeat
	return " (subs " & shortSide & "p CDL)"
end subsSuffix

on askSpeed(crf, hardwareQuality, intelBitrate)
	set speedPick to choose from list {"Normal", "Fast", "Very Fast", "Hardware (quickest)"} with prompt "Encoding speed?" default items {"Fast"}
	if speedPick is false then return ""
	set speedName to item 1 of speedPick
	if speedName is "Hardware (quickest)" then
		-- The Mac's video chip. Intel Macs can only be given a bitrate, not a quality.
		if (do shell script "uname -m") is "arm64" then return "-c:v h264_videotoolbox -q:v " & hardwareQuality
		return "-c:v h264_videotoolbox -allow_sw 1 -b:v " & intelBitrate
	end if
	set presetName to "medium"
	if speedName is "Fast" then set presetName to "fast"
	if speedName is "Very Fast" then set presetName to "veryfast"
	return "-c:v libx264 -preset " & presetName & " -crf " & crf
end askSpeed

on clockText(secs)
	set secs to secs as integer
	set hh to secs div 3600
	set mm to text -2 thru -1 of ("0" & ((secs mod 3600) div 60))
	set ss to text -2 thru -1 of ("0" & (secs mod 60))
	return (hh as text) & ":" & mm & ":" & ss
end clockText

-- Fill in the parts of a new name that differ from file to file:
-- {ext} is the original format, {p} the shorter side of the picture.
on fillSuffix(setupCmd, inPath, nameSuffix)
	set filled to nameSuffix
	if filled contains "{ext}" then
		set ext to do shell script "f=" & quoted form of inPath & "; printf '%s' \"${f##*.}\" | tr '[:upper:]' '[:lower:]'"
		set filled to replaceText(filled, "{ext}", ext)
	end if
	if filled contains "{p}" then
		set shortSide to do shell script setupCmd & "ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 " & quoted form of inPath & " | awk -F, 'NR==1 {print ($1<$2)?$1:$2}'"
		set filled to replaceText(filled, "{p}", shortSide)
	end if
	return filled
end fillSuffix

on replaceText(theText, oldPart, newPart)
	set AppleScript's text item delimiters to oldPart
	set pieces to text items of theText
	set AppleScript's text item delimiters to newPart
	set joined to pieces as text
	set AppleScript's text item delimiters to ""
	return joined
end replaceText

-- Run ffmpeg on each file in the background, showing a progress window.
on runJobs(setupCmd, videoFiles, nameSuffix, jobCmd)
	set failedNames to ""
	set fileTotal to count of videoFiles
	repeat with fileIndex from 1 to fileTotal
		set inPath to (item fileIndex of videoFiles) as text
		set shortName to do shell script "basename " & quoted form of inPath
		set outPath to do shell script "f=" & quoted form of inPath & "; printf '%s' \"${f%.*}\"" & quoted form of (fillSuffix(setupCmd, inPath, nameSuffix) & ".mp4")
		if (do shell script "[ -e " & quoted form of outPath & " ] && echo yes || echo no") is "yes" then
			set failedNames to failedNames & shortName & ": the new file already exists" & return
		else
			set totalSecs to (do shell script setupCmd & "ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 " & quoted form of inPath & " | awk '{print int($1)}'")
			if totalSecs is "" then set totalSecs to "0"
			set totalSecs to totalSecs as integer
			set workDir to do shell script "mktemp -d"
			set progressPath to workDir & "/progress"
			set statusPath to workDir & "/status"
			set logPath to workDir & "/log"
			set jobPid to do shell script setupCmd & "f=" & quoted form of inPath & "; o=" & quoted form of outPath & "; p=" & quoted form of progressPath & "; ( " & jobCmd & "; echo $? > " & quoted form of statusPath & " ) > " & quoted form of logPath & " 2>&1 < /dev/null & echo $!"

			set progress total steps to 100
			set progress completed steps to 0
			set progress description to "File " & fileIndex & " of " & fileTotal & ": " & shortName
			set progress additional description to "Starting…"
			set startTime to current date
			try
				repeat
					delay 1
					set exitText to do shell script "cat " & quoted form of statusPath & " 2>/dev/null || true"
					if exitText is not "" then exit repeat
					set doneSecs to (do shell script "tail -n 30 " & quoted form of progressPath & " 2>/dev/null | awk -F= '/^out_time_us=/ {t=$2} END {print int(t/1000000)}'") as integer
					set elapsedSecs to (current date) - startTime
					set infoLine to "Elapsed " & clockText(elapsedSecs)
					if doneSecs > 0 and totalSecs > 0 then
						set pct to (doneSecs * 100) div totalSecs
						if pct > 99 then set pct to 99
						set leftSecs to (elapsedSecs * (totalSecs - doneSecs)) div doneSecs
						if leftSecs < 0 then set leftSecs to 0
						set progress completed steps to pct
						set infoLine to (pct as text) & "%  •  " & infoLine & "  •  about " & clockText(leftSecs) & " left"
					end if
					set progress additional description to infoLine
				end repeat
			on error errText number errNumber
				-- Stop was clicked: end ffmpeg and remove the half-made file.
				do shell script "pkill -P " & jobPid & " || true; rm -f " & quoted form of outPath
				error errText number errNumber
			end try
			if exitText is not "0" then
				set why to do shell script "tail -n 3 " & quoted form of logPath
				set failedNames to failedNames & shortName & ": " & why & return
				do shell script "rm -f " & quoted form of outPath
			end if
		end if
	end repeat
	if failedNames is "" then
		set progress completed steps to 100
		display notification "Finished" with title "Chompy DL" sound name "Glass"
		display dialog "Finished. The new files are next to the originals." with title "Chompy DL" buttons {"OK"} default button "OK"
	else
		display alert "Some files didn't finish" message failedNames
	end if
end runJobs

on pickVideos(setupCmd)
	set chosen to choose file with prompt "Choose one or more videos (hold ⌘ for several)" with multiple selections allowed
	set videoFiles to {}
	repeat with aFile in chosen
		set end of videoFiles to POSIX path of aFile
	end repeat
	if (count of videoFiles) is 1 then
		showInfo(setupCmd, item 1 of videoFiles)
	else
		set nameList to ""
		repeat with videoFile in videoFiles
			set nameList to nameList & (do shell script "basename " & quoted form of (videoFile as text)) & return
		end repeat
		display dialog nameList with title ((count of videoFiles) as text) & " videos" buttons {"Cancel", "Continue"} default button "Continue"
	end if
	return videoFiles
end pickVideos

on pickVideo(setupCmd)
	set videoFile to POSIX path of (choose file with prompt "Choose the video")
	showInfo(setupCmd, videoFile)
	return videoFile
end pickVideo

on showInfo(setupCmd, videoFile)
	set probe to "f=" & quoted form of videoFile & "; p() { ffprobe -v error -pretty \"$@\" -of default=nw=1 \"$f\"; }; l() { r=$(ffprobe -v error -select_streams $1 -show_entries stream=codec_name,channels:stream_tags=language,title -of compact=p=0:nk=1:s=, \"$f\"); echo \"${r:-none}\"; }; "
	set report to "echo \"${f##*/}\"; echo; echo FILE; p -show_entries format=duration,size,bit_rate; echo; echo VIDEO; p -select_streams V -show_entries stream=codec_name,width,height,display_aspect_ratio,avg_frame_rate; echo; echo AUDIO; l a; echo; echo SUBTITLES; l s"
	set infoText to do shell script setupCmd & probe & report
	display dialog infoText with title "Video information" buttons {"Cancel", "Continue"} default button "Continue"
end showInfo
