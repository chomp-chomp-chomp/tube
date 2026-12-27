-- Chompy DL for Mac. Open in Script Editor, then File > Export > Application.

set menuItems to {"Download a video", "Pick videos from a link", "Download using my Chrome login", "Show video info", "Make videos smaller", "Convert videos to MP4", "Convert and burn a subtitle file", "Burn in subtitles already inside a video", "Update the downloader"}
set picked to choose from list menuItems with title "Chompy DL" with prompt "What do you want to do?" default items {"Download a video"}
if picked is false then return
set choice to item 1 of picked

set toolPath to "~/Downloads/yt-dlp_macos"
set setupCmd to "export PATH=\"/opt/homebrew/opt/ffmpeg-full/bin:/usr/local/opt/ffmpeg-full/bin:$PATH:/opt/homebrew/bin:/usr/local/bin\"; "
set installCmd to "[ -x " & toolPath & " ] || { curl -fL -o " & toolPath & " https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos && chmod +x " & toolPath & "; }; "
set evenSize to "scale=trunc(iw/2)*2:trunc(ih/2)*2"
set encodeOptions to " -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac "

if choice is "Show video info" then
	pickVideo(setupCmd)
	return
else if choice is "Make videos smaller" then
	set videoFiles to pickVideos(setupCmd)
	set sizeChoice to choose from list {"1080p", "720p", "480p", "Same resolution, more compressed"} with prompt "How small?" default items {"720p"}
	if sizeChoice is false then return
	set sizeName to item 1 of sizeChoice
	if sizeName is "Same resolution, more compressed" then
		set sizeFilter to evenSize
		set sizeName to "smaller"
	else
		set n to text 1 thru -2 of sizeName
		set sizeFilter to "scale='if(gt(iw,ih),-2,min(" & n & ",iw))':'if(gt(iw,ih),min(" & n & ",ih),-2)'"
	end if
	set runCmd to forEachFile(videoFiles, "ffmpeg -nostdin -n -i \"$f\" -vf \"" & sizeFilter & "\" -c:v libx264 -crf 26 -pix_fmt yuv420p -c:a aac -b:a 128k \"${f%.*} " & sizeName & ".mp4\"")
else if choice is "Convert videos to MP4" then
	set videoFiles to pickVideos(setupCmd)
	set runCmd to forEachFile(videoFiles, "ffmpeg -nostdin -n -i \"$f\" -vf \"" & evenSize & "\"" & encodeOptions & "\"${f%.*} converted.mp4\"")
else if choice is "Convert and burn a subtitle file" then
	set videoFile to pickVideo(setupCmd)
	set subFile to POSIX path of (choose file with prompt "Choose the subtitle file")
	set runCmd to "f=" & quoted form of videoFile & "; s=" & quoted form of subFile & "; d=$(mktemp -d) && cp \"$s\" \"$d/subs.${s##*.}\" && cd \"$d\" && ffmpeg -n -i \"$f\" -vf \"subtitles=subs.${s##*.}," & evenSize & "\"" & encodeOptions & "\"${f%.*} subtitled.mp4\""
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
		set answer to choose from list trackList with prompt "Which subtitles?"
		if answer is false then return
		set chosenTrack to item 1 of answer
	end if
	set trackNumber to ((text 1 thru ((offset of ":" in chosenTrack) - 1) of chosenTrack) as integer) - 1
	if chosenTrack contains "pgs" or chosenTrack contains "dvd_sub" or chosenTrack contains "dvb_sub" or chosenTrack contains "xsub" then
		-- picture-based subtitles are laid on top of the video
		set runCmd to "f=" & quoted form of videoFile & "; ffmpeg -n -i \"$f\" -filter_complex \"[0:v:0][0:s:" & trackNumber & "]overlay," & evenSize & "[v]\" -map \"[v]\" -map \"0:a:0?\"" & encodeOptions & "\"${f%.*} subtitled.mp4\""
	else
		set runCmd to "f=" & quoted form of videoFile & "; d=$(mktemp -d) && ln -s \"$f\" \"$d/in\" && cd \"$d\" && ffmpeg -n -i \"$f\" -vf \"subtitles=in:si=" & trackNumber & "," & evenSize & "\"" & encodeOptions & "\"${f%.*} subtitled.mp4\""
	end if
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

-- Run one command on each file in turn, with $f as the file. Fails if any did.
on forEachFile(videoFiles, fileCommand)
	set fileList to ""
	repeat with videoFile in videoFiles
		set fileList to fileList & " " & quoted form of (videoFile as text)
	end repeat
	return "failed=0; for f in" & fileList & "; do " & fileCommand & " || failed=$((failed+1)); done; echo \"Files that failed: $failed\"; [ $failed -eq 0 ]"
end forEachFile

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
