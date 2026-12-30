set -eu
node foley.cjs
node render.cjs | ffmpeg -v error -y -f rawvideo -pixel_format rgba -video_size 1280x720 -framerate 30 -i - -f s16le -ar 48000 -ac 2 -i fx.pcm -i bed.m4a -filter_complex '[2:a]volume=0.78[m];[1:a][m]amix=inputs=2:normalize=0,alimiter=limit=0.94:latency=1,atrim=end=21[a]' -map 0:v -map '[a]' -c:v libx264 -threads 6 -preset veryfast -crf 18 -maxrate 2700k -bufsize 3000k -pix_fmt yuv420p -g 30 -c:a aac -b:a 144k -movflags +faststart entrance.mp4
ffmpeg -loglevel error -y -ss 1.08 -i entrance.mp4 -frames:v 1 -q:v 2 entrance-poster.jpg
ffmpeg -loglevel error -y -i entrance.mp4 -vf 'fps=1.5,scale=238:-2,tile=4x8' -frames:v 1 preview.jpg
