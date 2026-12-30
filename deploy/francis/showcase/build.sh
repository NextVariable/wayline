set -eu
node foley.cjs
node render.cjs | ffmpeg -v error -y -f rawvideo -pixel_format rgba -video_size 1280x720 -framerate 30 -i - -f s16le -ar 48000 -ac 2 -i fx.pcm -c:v libx264 -threads 5 -preset veryfast -crf 19 -maxrate 2400k -bufsize 2800k -pix_fmt yuv420p -g 30 -c:a aac -b:a 96k -movflags +faststart entrance.mp4
ffmpeg -loglevel error -y -ss 12.9 -i entrance.mp4 -frames:v 1 -q:v 2 entrance-poster.jpg
ffmpeg -loglevel error -y -i entrance.mp4 -vf 'fps=1.5,scale=285:-2,tile=4x6' -frames:v 1 preview.jpg
