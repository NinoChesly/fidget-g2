#!/bin/sh
# Fills site/media/ with the owner's media, which is never committed: the film, its poster, and the G2 render with its
# one lens, that lens's mask and the lens's opening. FIDGET_MEDIA names the folder they come from, laid out as:
#   film.mp4  poster-19.jpg  g2/frame-hd.webp  g2/lens-r.png  g2/lens-open.png
# Needs ffmpeg (the film is checked and moved to play from its start; the poster is cut from its frame). The site builds
# and runs without any of it.
set -eu

src="${FIDGET_MEDIA:?set FIDGET_MEDIA to the folder that holds film.mp4 and g2/}"
here="$(cd "$(dirname "$0")/.." && pwd)"
out="$here/media"
poster="${FIDGET_POSTER:-poster-19.jpg}"

rm -rf "$out"
mkdir -p "$out/g2"

# The film: H.264 and AAC in MP4, its index at the front so it plays while it loads. Re-encoded only when it is not
# H.264 or is larger than 25 MiB.
codec="$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$src/film.mp4")"
bytes="$(wc -c < "$src/film.mp4" | tr -d ' ')"
if [ "$codec" = "h264" ] && [ "$bytes" -le 26214400 ]; then
  ffmpeg -v error -y -i "$src/film.mp4" -c copy -movflags +faststart "$out/film.mp4"
else
  ffmpeg -v error -y -i "$src/film.mp4" -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$out/film.mp4"
fi

# The poster: the film's frame with the big squirrel and his name, moved up 16 % with black under it, so his ears and
# tail stand in the strip of the frame that shows in the first screen. 1600 px wide.
ffmpeg -v error -y -i "$src/$poster" -vf "crop=iw:ih*0.84:0:ih*0.16,pad=iw:iw*9/16:0:0:black,scale=1600:-2" -q:v 3 "$out/poster.jpg"

# The render with its one lens (the other faded out at the bridge), and that lens's mask: drawn in greys, made white with
# the greys as its alpha, as a CSS mask reads it in every browser.
cp "$src/g2/frame-hd.webp" "$out/g2/"
ffmpeg -v error -y -i "$src/g2/lens-r.png" -filter_complex "[0]format=gray[a];[0]format=gray,geq=lum=255[w];[w][a]alphamerge,format=ya8" "$out/g2/lens-r.png"
# The lens's opening, for the shade inside it: the rim's inner edge as the render's own transparency draws it, hard-edged,
# white with the opening as its alpha. It comes with the render (made from it once, by the script kept beside it): the
# mask above fades out inside the rim and does not follow it, so a shade cut by that one would not meet the frame.
cp "$src/g2/lens-open.png" "$out/g2/"

# The share picture, when the folder has one (scripts/og.mjs makes it); the page names it only when it is here.
if [ -f "$src/og.png" ]; then
  cp "$src/og.png" "$out/og.png"
else
  echo "media: no og.png in $src yet; build, run scripts/og.mjs, then run this again" >&2
fi

echo "media: $(du -sh "$out" | cut -f1) in $out"
