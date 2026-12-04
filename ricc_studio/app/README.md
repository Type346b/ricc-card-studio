# app/

这个目录用来放**你自己从游戏客户端提取**的动态频道 H5 前端，仓库不包含任何官方代码或美术资源。

首次使用执行：

```powershell
python tools/fetch_webview.py
```

脚本会从官方 CDN 下载当前版本的 HTML/JS/CSS/字体/图片到本目录。
下载下来的文件仅限你本机个人使用，不要提交到 Git，也不要再分发。

`app/` 下的内容已被 `.gitignore` 忽略，只有本说明文件会进仓库。
