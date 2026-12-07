# RICC Studio

本地动态卡片工坊，当前发布 **Windows PC** 版。

- 官方动态频道 H5 预览
- 文字 / 图片 / 音乐动态编辑
- 本机数据存储
- 批量删除动态
- 卡片图 / 帖子详情导出
- 不使用云服务，不需要登录

> 原创代码采用 **MIT** 许可（见 `LICENSE`），MIT 只覆盖原创代码，不覆盖随仓库分发的官方素材。本项目是非官方个人工具，与游戏官方及任何平台无关联。

## 下载

到 GitHub Releases 下载最新版本：

**<https://github.com/Type346b/ricc-card-studio/releases/latest>**

发布资源：

| 文件 | 平台 | 大小 | SHA256 |
|---|---|---|---|
| `RICC-Studio-PC.zip` | Windows 10/11 x64 | 69.3 MB | `FC81BB13D227B203D731F2377130746E1AD7054F0F009F972E24A9E41A88D9D2` |

直接下载：

- [RICC-Studio-PC.zip](https://github.com/Type346b/ricc-card-studio/releases/download/v1.0.0/RICC-Studio-PC.zip)

## Windows PC

1. 下载 `RICC-Studio-PC.zip`
2. 解压到任意目录
3. 双击 `RICC-Studio.exe` 直接运行
4. 或双击 `一键安装.bat` 安装到 `%LOCALAPPDATA%\RICC Studio` 并创建桌面快捷方式

启动后：

```text
http://127.0.0.1:8770/
```

数据目录：

```text
data/posts.json
data/uploads/
data/avatars/
```

升级前请备份 `data/`。

发布包默认是空帖子列表，不包含测试帖子。需要清理已有内容时，使用工坊里的“批量删除”。

## 测试说明

发布包默认**不包含测试帖子**，首次打开为空列表。

开发用测试场景说明：

- `TEST_CASES.md`

## 目录

```text
.
├─ ricc_studio/
│  ├─ server.py              本地 HTTP 服务 + 模拟频道 API
│  ├─ editor/                PC 前端
│  └─ app/                   官方动态频道 H5
├─ release_launcher.py       Windows 发布版启动器
├─ README.md
├─ TEST_CASES.md
└─ LICENSE
```

## 本地开发

需要 Python 3.10+：

```powershell
cd ricc_studio
python server.py --port 8770 --open
```

打开：

```text
http://127.0.0.1:8770/
```

PC 入口：

```text
/studio
/channel
```

## 许可

- 本项目原创代码：MIT（见 `LICENSE`）
- `dom-to-image-more`：MIT
- Oswald：SIL OFL 1.1
- 官方 H5 与游戏素材：版权归原权利人，不在 MIT 范围内

详见 `LICENSE`、`NOTICE.md` 和 `ASSETS_AND_LICENSES.md`。


