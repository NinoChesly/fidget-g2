#!/bin/sh
# Fills site/media/ with the owner's media, which is never committed: the film, its poster, the glasses renders and
# their lens masks. FIDGET_MEDIA names the folder they come from, laid out as:
#   film.mp4  poster-21.jpg  g2/frame-hi.png  g2/mask-l.png  g2/mask-r.png  g2/three-quarter.png
# Needs ffmpeg (the film is checked and moved to play from its start) and cwebp (the renders as WebP with alpha).
# The site builds and runs without any of it.
set -eu

src="${FIDGET_MEDIA:?set FIDGET_MEDIA to the folder that holds film.mp4 and g2/}"
here="$(cd "$(dirname "$0")/.." && pwd)"
out="$here/media"
poster="${FIDGET_POSTER:-poster-21.jpg}"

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

# The poster: one frame of the film, 1600 px wide.
ffmpeg -v error -y -i "$src/$poster" -vf scale=1600:-2 -q:v 3 "$out/poster.jpg"

# The front render with its two lens masks (the masks keep their size: they are stretched over each lens), and the
# second angle for the closing sheet.
cwebp -quiet -q 88 -alpha_q 100 "$src/g2/frame-hi.png" -o "$out/g2/frame.webp"
cp "$src/g2/mask-l.png" "$src/g2/mask-r.png" "$out/g2/"
cwebp -quiet -q 88 -alpha_q 100 -resize 1200 0 "$src/g2/three-quarter.png" -o "$out/g2/side.webp"

echo "media: $(du -sh "$out" | cut -f1) in $out"
