# app/

动态频道 H5 前端，`/channel` 与详情页用的就是它。

这份官方前端**有意保留在仓库里**（40 个文件，约 20 MB）：clone 后直接运行 `python server.py --open` 就能看到频道，不需要额外抓取。

## 使用限制

- 版权归 Hypergryph 所有，**禁止任何形式的商业使用**
- 禁止再分发这些官方文件（包括打包进你自己的项目、公开镜像、二次发布）
- 仅限本机个人预览与创作测试

`.gitignore` 里的 `ricc_studio/app/*` 对**已跟踪**文件无效，这些文件会随仓库一起分发，请不要据此认为“仓库不含官方素材”。

## 更新前端

官方 H5 版本更新后执行：

```powershell
python tools/fetch_webview.py
```

脚本会从官方 CDN 重新拉取当前版本的 HTML / JS / CSS / 字体 / 图片并覆盖本目录。
