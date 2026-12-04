@echo off
chcp 936 >nul 2>nul
title RICC Studio - 罗德岛动态频道自制工坊
cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel%==0 (
    python server.py --port 8770 --open
    goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 server.py --port 8770 --open
    goto :eof
)

echo.
echo 没有找到 Python。请先安装 Python 3.9+ 并勾选 "Add to PATH"。
echo.
pause