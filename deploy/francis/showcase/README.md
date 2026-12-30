# Wayline · 下一程

22.1 秒，1280 × 720，30 fps。示例会议和订单不涉及个人数据。workspace.png 为公开产品实拍。音效为程序生成的气流、刻度与提示音。修改后保留固定发布路径，官网直接使用产品域名。

在本目录安装 @napi-rs/canvas，确保系统有 Inter、Noto Sans CJK JP 和 ffmpeg。运行以下命令，提交成片和封面，勿提交中间音频。

```sh
node foley.cjs
node render.cjs | ffmpeg -y -f rawvideo -pixel_format rgba -s 1280x720 -r 30 -i - -f s16le -ar 48000 -ac 2 -i fx.pcm -c:v libx264 -threads 6 -preset veryfast -crf 18 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags faststart entrance.mp4
ffmpeg -y -ss 1.8 -i entrance.mp4 -frames:v 1 -q:v 2 entrance-poster.jpg
```
