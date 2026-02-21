#!/bin/bash

# 配置路径
LOCAL_DIR="$(dirname "$0")"
REMOTE_DIR="/data/local/tmp"

# 文件名定义
INJECT_BIN="arloinject"
SCRIPT_JS="script.js"
RUN_SH="run_inject.sh"

# 切换到脚本所在目录
cd "$LOCAL_DIR"

echo "========================================"
echo "      PDD Goods Inject 部署脚本"
echo "========================================"

# 1. 检查设备连接
echo "[*] 检查 ADB 连接..."
adb get-state > /dev/null 2>&1
if [ $? -ne 0 ]; then
    echo "[-] 未检测到设备，请检查 USB 连接或 ADB 状态。"
    exit 1
fi
echo "[+] 设备已连接。"

# 2. 检查并上传 arloinject
echo "[*] 检查远程 $INJECT_BIN..."
# 使用 adb shell ls 检查文件是否存在，如果返回 0 则存在
adb shell "ls $REMOTE_DIR/$INJECT_BIN" > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo "[!] $INJECT_BIN 已存在，跳过上传 (节省时间)。"
else
    echo "[*] $INJECT_BIN 不存在，正在上传..."
    if [ -f "$INJECT_BIN" ]; then
        adb push "$INJECT_BIN" "$REMOTE_DIR/"
        if [ $? -eq 0 ]; then
            echo "[+] $INJECT_BIN 上传成功。"
        else
            echo "[-] $INJECT_BIN 上传失败！"
            exit 1
        fi
    else
        echo "[-] 本地未找到 $INJECT_BIN，请确认文件存在。"
        exit 1
    fi
fi

# 3. 始终上传脚本文件 (script.js 和 run_inject.sh)
echo "[*] 上传脚本文件..."
if [ -f "$SCRIPT_JS" ]; then
    adb push "$SCRIPT_JS" "$REMOTE_DIR/"
    echo "[+] $SCRIPT_JS 上传成功。"
else
    echo "[-] 警告: 本地未找到 $SCRIPT_JS"
fi

if [ -f "$RUN_SH" ]; then
    adb push "$RUN_SH" "$REMOTE_DIR/"
    echo "[+] $RUN_SH 上传成功。"
else
    echo "[-] 警告: 本地未找到 $RUN_SH"
fi

# 4. 设置权限
echo "[*] 设置执行权限..."
adb shell "chmod +x $REMOTE_DIR/$INJECT_BIN"
adb shell "chmod +x $REMOTE_DIR/$RUN_SH"

echo "========================================"
echo "[+] 部署完成！"
echo "您可以执行以下命令开始注入:"
echo "adb shell $REMOTE_DIR/$RUN_SH"
echo "========================================"
