package com.ricc.studio;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER = 2001;
    private static final String APP_URL = "http://127.0.0.1:8770/m/studio";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int retryCount = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(207, 207, 203));
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new SaveBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectDownloadBridge(view);
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (retryCount < 25 && failingUrl != null && failingUrl.startsWith("http://127.0.0.1:8770")) {
                    retryCount += 1;
                    handler.postDelayed(() -> view.loadUrl(APP_URL), 1200);
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(Intent.createChooser(intent, "选择图片"), FILE_CHOOSER);
                } catch (Exception error) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        showLoading();

        Python.start(new AndroidPlatform(this));
        new Thread(() -> {
            try {
                File base = new File(getFilesDir(), "ricc");
                File stamp = new File(base, ".asset_version");
                boolean current = stamp.isFile() && "1".equals(readSmallFile(stamp));
                if (!current) {
                    copyAssetTree("ricc", base);
                    try (OutputStream output = new FileOutputStream(stamp)) {
                        output.write("1".getBytes("UTF-8"));
                    }
                }
                Python.getInstance().getModule("android_bootstrap")
                        .callAttr("run", base.getAbsolutePath());
            } catch (Throwable error) {
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this,
                            "启动失败：" + error.getMessage(), Toast.LENGTH_LONG).show();
                    showError(error.getMessage());
                });
            }
        }, "ricc-python-server").start();

        new Thread(this::waitForServer, "ricc-server-wait").start();
    }


    private String readSmallFile(File file) {
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] data = new byte[(int) Math.min(file.length(), 128)];
            int read = input.read(data);
            return read > 0 ? new String(data, 0, read, "UTF-8").trim() : "";
        } catch (Exception error) {
            return "";
        }
    }

    private void showLoading() {
        String html = "<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<style>html,body{height:100%;margin:0;background:#cfcfcb;color:#111;font-family:sans-serif}"
                + "body{display:grid;place-items:center}main{text-align:center;padding:28px}"
                + "b{font-size:26px;letter-spacing:.12em}span{display:block;margin-top:16px;color:#555;font-size:14px}"
                + ".bar{width:180px;height:3px;background:#aaa;margin:22px auto 0;overflow:hidden}"
                + ".bar i{display:block;width:45%;height:100%;background:#00c2c7;animation:m 1.2s infinite ease-in-out}"
                + "@keyframes m{0%{transform:translateX(-120%)}100%{transform:translateX(340%)}}</style></head>"
                + "<body><main><b>RICC STUDIO</b><span>正在启动本地服务…</span><div class=\"bar\"><i></i></div></main></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private void showError(String message) {
        String safe = message == null ? "未知错误" : message
                .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
        String html = "<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<style>html,body{height:100%;margin:0;background:#cfcfcb;color:#111;font-family:sans-serif}"
                + "body{display:grid;place-items:center}main{padding:24px;text-align:center}b{font-size:24px}"
                + "p{color:#8a2b20;font-size:13px;line-height:1.6}</style></head>"
                + "<body><main><b>启动失败</b><p>" + safe + "</p></main></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private void waitForServer() {
        for (int i = 0; i < 180; i += 1) {
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress("127.0.0.1", 8770), 300);
                runOnUiThread(() -> {
                    retryCount = 0;
                    webView.loadUrl(APP_URL);
                });
                return;
            } catch (Exception ignored) {
                try {
                    Thread.sleep(500);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
        runOnUiThread(() -> showError("本地服务启动超时"));
    }

    private void copyAssetTree(String assetPath, File target) throws IOException {
        String[] children = getAssets().list(assetPath);
        if (children == null || children.length == 0) {
            target.getParentFile().mkdirs();
            try (InputStream input = getAssets().open(assetPath);
                 OutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[1024 * 128];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    output.write(buffer, 0, read);
                }
            }
            return;
        }
        target.mkdirs();
        for (String child : children) {
            copyAssetTree(assetPath + "/" + child, new File(target, child));
        }
    }

    private void injectDownloadBridge(WebView view) {
        String script = "(function(){" +
                "if(window.__riccAndroidBridgeInstalled)return;" +
                "window.__riccAndroidBridgeInstalled=true;" +
                "function save(dataUrl,name){" +
                "  var bridge=window.AndroidBridge||(window.top&&window.top.AndroidBridge);" +
                "  if(!bridge)return;" +
                "  if(dataUrl.indexOf('data:')===0){" +
                "    var comma=dataUrl.indexOf(',');" +
                "    if(comma>0)bridge.saveBase64(dataUrl.substring(comma+1),name||'RICC.png');" +
                "  }else if(dataUrl.indexOf('blob:')===0){" +
                "    fetch(dataUrl).then(function(r){return r.blob();}).then(function(blob){" +
                "      var reader=new FileReader();" +
                "      reader.onload=function(){var s=reader.result;var c=s.indexOf(',');if(c>0)bridge.saveBase64(s.substring(c+1),name||'RICC.png');};" +
                "      reader.readAsDataURL(blob);" +
                "    });" +
                "  }" +
                "}" +
                "document.addEventListener('click',function(e){" +
                "  var a=e.target.closest&&e.target.closest('a[download]');" +
                "  if(!a)return;var href=a.href||'';" +
                "  if(href.indexOf('data:')!==0&&href.indexOf('blob:')!==0)return;" +
                "  e.preventDefault();e.stopPropagation();" +
                "  save(href,a.download||'RICC.png');" +
                "},true);" +
                "})();";
        view.evaluateJavascript(script, null);
        view.postDelayed(() -> {
            try {
                view.evaluateJavascript(
                        "document.querySelectorAll('iframe').forEach(function(f){try{f.contentWindow.eval(" +
                                "'" + script.replace("\\", "\\\\").replace("'", "\\'") + "'" +
                                ")}catch(e){}});", null);
            } catch (Exception ignored) {
            }
        }, 1800);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(
                        WebChromeClient.FileChooserParams.parseResult(resultCode, data));
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private class SaveBridge {
        @JavascriptInterface
        public void saveBase64(String base64, String filename) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String safe = (filename == null || filename.trim().isEmpty()) ? "RICC.png" : filename;
                safe = safe.replaceAll("[\\\\/:*?\"<>|]+", "_");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safe);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH,
                            Environment.DIRECTORY_PICTURES + "/RICC Studio");
                    Uri uri = getContentResolver().insert(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream output = getContentResolver().openOutputStream(uri)) {
                            if (output != null) output.write(bytes);
                        }
                    }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(
                            Environment.DIRECTORY_PICTURES), "RICC Studio");
                    dir.mkdirs();
                    File file = new File(dir, safe);
                    try (OutputStream output = new FileOutputStream(file)) {
                        output.write(bytes);
                    }
                }
                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this, "已保存到相册", Toast.LENGTH_SHORT).show());
            } catch (Throwable error) {
                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this, "保存失败：" + error.getMessage(), Toast.LENGTH_LONG).show());
            }
        }
    }
}
