# RICC Studio

本地动态卡片工坊，当前发布 **Windows PC** 版。

- 官方动态频道 H5 预览
- 文字 / 图片 / 音乐动态编辑
- 本机数据存储
- 批量删除动态
- 卡片图 / 帖子详情导出
- 内容自检：服务端拦截，词库只以加密资源存在
- 不使用云服务，不需要登录

> 本项目是非官方个人工具，与游戏官方及任何平台无关联。官方 H5、角色头像、字体等素材版权归原权利人所有，仅限本机个人创作与学习使用，请勿商业使用或二次分发。

## 下载

到 GitHub Releases 下载最新版本：

**<https://github.com/Type346b/ricc-card-studio/releases/latest>**

发布资源：

| 文件 | 平台 | 大小 | SHA256 |
|---|---|---|---|
| `RICC-Studio-PC.zip` | Windows 10/11 x64 | 69.4 MB | `0178F0595D61A080E0C11188DAB78930E11B32F98AC7FACA8E4179079A15F228` |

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

## 内容自检

PC 版内置离线内容自检系统：

- 保存帖子时检查正文、标题、作者名、点赞名单、评论
- 发布评论时检查作者名与评论内容
- 高风险内容直接拦截
- 词库为 **AES-256-GCM** 加密资源
- PC 由原生 `sensitive_native.dll` 解密并匹配
- Python 只调用“是否命中/等级”，不接收完整词表
- 公开源码**不包含**加密词库、密钥或可用的密钥源码
- 服务端不提供词库查询接口，页面不会显示词条

这是离线客户端防护，无法保证绝对不可逆向；请知悉。

## 测试说明

发布包默认**不包含测试帖子**，首次打开为空列表。

开发用测试场景说明：

- `TEST_CASES.md`

## 目录

```text
.
├─ ricc_studio/
│  ├─ server.py              本地 HTTP 服务 + 模拟频道 API
│  ├─ sensitive.py           内容自检调用接口（发布包内含加密词库）
│  ├─ editor/                PC 前端
│  └─ app/                   官方动态频道 H5
├─ native/                   原生模块说明（公开源码不含密钥）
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

- 本项目原创代码：MIT
- `dom-to-image-more`：MIT
- Oswald：SIL OFL 1.1
- 官方 H5 与游戏素材：版权归原权利人，仅限本机个人使用

详见 `LICENSE`、`NOTICE.md` 和 `ASSETS_AND_LICENSES.md`。
