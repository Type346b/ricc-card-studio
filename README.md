# RICC Studio

本地动态卡片工坊，当前发布 **Windows PC** 版。

- 官方动态频道 H5 预览
- 文字 / 图片 / 音乐动态编辑
- 本机数据存储
- 批量删除动态
- 卡片图 / 帖子详情导出
- 不使用云服务，不需要登录

> **许可分割：本项目原创代码为 MIT，允许商用**（见 `LICENSE`）。随仓库与发布包分发的**官方素材**（动态频道 H5、干员头像、字体等）版权归 Hypergryph，**禁止商业使用、禁止再分发**，仅限本机个人预览与创作。
>
> 因此若要用于商业目的，请先移除全部官方素材。本项目是非官方个人工具，与游戏官方及任何平台无关联。

## 下载

到 GitHub Releases 下载最新版本：

**<https://github.com/Type346b/ricc-card-studio/releases/latest>**

发布资源：

| 文件 | 平台 | 大小 | SHA256 |
|---|---|---|---|
| `RICC-Studio-PC.zip` | Windows 10/11 x64 | 69.3 MB | `2C14EFB3C67E95A599CC05C95CFF2D5134D50F38AEB8042F0D10E24A8AF1479E` |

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

## 许可（代码 MIT / 素材非商用）

| 内容 | 许可 | 能否商用 |
| --- | --- | --- |
| 本项目原创代码（服务端、编辑器、脚本、文档） | MIT，见 `LICENSE` | **可以** |
| `dom-to-image-more` | MIT | 可以 |
| Oswald 字体 | SIL OFL 1.1 | 可以 |
| 官方动态频道 H5、干员头像、字体等游戏素材 | 版权归 Hypergryph，不在 MIT 范围内 | **不可以**，且禁止再分发 |

MIT 只覆盖原创代码；官方素材不适用 MIT。仓库与发布包因为带着官方素材，所以**整份副本**只能用于本机个人预览与创作；要商用请先移除官方素材。

详见 `LICENSE`、`NOTICE.md` 和 `ASSETS_AND_LICENSES.md`。


