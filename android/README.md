# Android 工程

这里是 APK 的 Android 源码（Gradle + Chaquopy + WebView）。

## 构建前准备

需要把主版本资源放到：

```text
android/app/src/main/assets/ricc/
```

至少包含：

```text
server.py
sensitive.py
data/sensitive.dat
data/posts.json
data/avatars.json
data/avatars/
data/uploads/
editor/
app/
```

这些资源来自项目根目录的 `ricc_studio/` 和 `data/`。

## 环境

- Android Studio 2025.3.1+
- JDK 17
- Gradle 9.2.1
- Android Gradle Plugin 9.0.1
- Chaquopy 17.2.0
- Python 3.11
- compileSdk / targetSdk 36，minSdk 24

## 构建

```powershell
$env:JAVA_HOME='C:\Program Files\Java\jdk-17'
gradle -p android :app:assembleRelease
```

输出：

```text
android/app/build/outputs/apk/release/app-release.apk
```

Android 工程使用 debug signingConfig 生成可安装 release APK；正式上架请替换为自己的签名。
