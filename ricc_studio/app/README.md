# app/

动态频道 H5 前端，`/channel` 与详情页用的就是它。

当前仓库**已经包含**这份官方前端（40 个文件，约 20 MB），clone 下来直接运行 `python server.py --open` 就能看到频道，不用额外步骤。

> 官方素材版权归 Hypergryph，按发布要求保留在这里，仅限本机个人使用，不得商用或二次分发。详见根目录 `NOTICE.md` 与 `ASSETS_AND_LICENSES.md`。

如果你希望本地只保留自制代码：

1. 删除本目录下的官方文件（保留本 README）
2. 需要时再执行：

```powershell
python tools/fetch_webview.py
```

脚本会从官方 CDN 下载当前版本的 HTML / JS / CSS / 字体 / 图片到本目录。

## 关于 .gitignore

`.gitignore` 里写有 `ricc_studio/app/*`，但这些文件**已经被 Git 跟踪**，忽略规则对已跟踪文件不生效，所以它们仍然会进仓库。

若要让忽略规则生效（即仓库不再携带官方前端），需要：

```powershell
git rm -r --cached ricc_studio/app
git commit -m "chore: stop tracking official H5 bundle"
```

之后 `app/` 只剩本说明，用户按上面的步骤自行抓取。代价是 clone 后必须多跑一次 `tools/fetch_webview.py` 才能打开频道。