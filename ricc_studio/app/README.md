# app/

动态频道 H5 前端，`/channel` 与详情页用的就是它。

这份官方前端**有意保留在仓库里**（40 个文件，约 20 MB）：clone 后直接运行 `python server.py --open` 就能看到频道，不需要额外抓取。

本目录是官方素材，不在本项目的 MIT 许可范围内。

`.gitignore` 里的 `ricc_studio/app/*` 对**已跟踪**文件无效，这些文件会随仓库一起分发。

## 更新前端

官方 H5 版本更新后执行：

```powershell
python tools/fetch_webview.py
```

脚本会从官方 CDN 重新拉取当前版本的 HTML / JS / CSS / 字体 / 图片并覆盖本目录。
