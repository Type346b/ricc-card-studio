# RICC Studio

本地动态卡片工坊，提供 **Windows PC** 与 **Android APK** 两个发布版。

- 官方动态频道 H5 预览
- 文字 / 图片 / 音乐动态编辑
- 本机数据存储
- 卡片图 / 帖子详情导出
- 内容自检：PC 与 APK 都内置，服务端拦截，词库只以加密资源存在
- 不使用云服务，不需要登录

> 本项目是非官方个人工具，与游戏官方及任何平台无关联。官方 H5、角色头像、字体等素材版权归原权利人所有，仅限本机个人创作与学习使用，请勿商业使用或二次分发。

## 下载

到 GitHub Releases 下载最新版本：

**<https://github.com/Type346b/ricc-card-studio/releases/latest>**

发布资源：

| 文件 | 平台 | 大小 | SHA256 |
|---|---|---|---|
| `RICC-Studio-PC.zip` | Windows 10/11 x64 | 76.7 MB | `9214CAF9035F7CA44C1C4ABA6A3C1AF8EF5A073ABD5B0CA5E89ADA8CCA71BAC0` |
| `RICC-Studio-Android.apk` | Android 7.0+ | 86.4 MB | `34911564816C0ACA5567CF9B3E6A96210257B8F788F7068448B63E73D16E1CF3` |

直接下载：

- [RICC-Studio-PC.zip](https://github.com/Type346b/ricc-card-studio/releases/download/v1.0.0/RICC-Studio-PC.zip)
- [RICC-Studio-Android.apk](https://github.com/Type346b/ricc-card-studio/releases/download/v1.0.0/RICC-Studio-Android.apk)

Android APK 使用本地测试签名，可直接侧载安装；如需上架应用商店，请替换为正式签名。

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

## Android APK

1. 下载 `RICC-Studio-Android.apk`
2. 在手机上允许“安装未知来源应用”
3. 安装并打开 **RICC Studio**
4. 首次启动会复制本地资源，显示启动页，通常需要十几秒；之后启动会快很多

APK 内置 Python 服务与 WebView，启动后访问本机 `127.0.0.1:8770`，不需要电脑配合。

支持：

- 本机相册选择头像 / 图片
- 音乐播放
- 保存导出的图片到系统相册

> 首次启动如果停留在启动页，请等待资源复制完成；不要在复制过程中强行关闭应用。

## 内容自检

PC 和 APK 都内置同一套内容自检系统：

- 保存帖子时检查正文、标题、作者名、点赞名单、评论
- 发布评论时检查作者名与评论内容
- 高风险内容直接拦截
- 发布包内词库为 **AES-256-GCM** 加密资源
- PC 发布包由原生 `sensitive_native.dll` 解密并匹配
- APK 发布包由私有 `SensitiveFilter` 解密并匹配
- 公开源码**不包含**加密词库、密钥或可用的密钥源码
- Python 只调用“是否命中/等级”，不接收完整词表
- 服务端不提供词库查询接口，页面不会显示词条
- 这是离线客户端防护，无法保证绝对不可逆向；请知悉

这是本地辅助自检，不替代平台审核、人工审核或法律意见。

## 测试数据

仓库和发布包内提供剧情化测试数据：

- 30 条帖子：文字 10 / 图片 10 / 音乐 10
- 85 条评论，包含楼中楼与图片评论
- 覆盖短文本、长文本、多图、不同图片比例、零评论、多评论、零点赞、多点赞、音乐封面等场景

测试说明见：

- `TEST_CASES.md`
- `docs/ANDROID.md`

## 目录

```text
.
├─ ricc_studio/
│  ├─ server.py              本地 HTTP 服务 + 模拟频道 API
│  ├─ sensitive.py           加密词库加载与内容自检
│  ├─ data/sensitive.dat     加密词库
│  ├─ editor/                PC / 手机前端
│  ├─ app/                   官方动态频道 H5
│  └─ tools/
├─ android/                  Android 工程源码（公开源码不含密钥）
├─ native/                   原生模块构建说明（公开源码不含密钥）
├─ release_launcher.py       Windows 发布版启动器
├─ README.md
├─ TEST_CASES.md
└─ docs/ANDROID.md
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

手机入口：

```text
/m/studio
/m/channel
```

## Android 构建

源码位于发布目录的 Android 工程中，使用：

- Android Studio 2025.3.1 或更新
- JDK 17 / Android Studio JBR 21
- Gradle 9.2.1
- Android Gradle Plugin 9.0.1
- Chaquopy 17.2.0
- Python 3.11
- compileSdk / targetSdk 36，minSdk 24

核心结构：

```text
app/src/main/python/android_bootstrap.py   启动 Python 服务
app/src/main/java/com/ricc/studio/MainActivity.java   WebView + 相册保存桥
app/src/main/assets/ricc/                   H5、编辑器、测试数据与加密词库
```

构建命令：

```powershell
$env:JAVA_HOME='C:\Program Files\Java\jdk-17'
gradle -p android :app:assembleRelease
```

## 许可

- 本项目原创代码：MIT
- `dom-to-image-more`：MIT
- Oswald：SIL OFL 1.1
- 官方 H5 与游戏素材：版权归原权利人，仅限本机个人使用

详见 `LICENSE`、`NOTICE.md` 和 `ASSETS_AND_LICENSES.md`。
