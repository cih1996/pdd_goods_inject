#!/bin/bash

# Frida Server 配置
FRIDA_SERVER_LOCAL="./fd-server-17.6.2-android-arm64"
FRIDA_SERVER_REMOTE="/data/local/tmp/frida-server"
FRIDA_PORT=27043  # 自定义端口，避免使用默认的 27042

# 颜色输出
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}[*] Frida Server 启动脚本${NC}"
echo -e "${YELLOW}[*] 使用端口: ${FRIDA_PORT}${NC}"
echo ""

# 1. 检查本地 frida-server 文件是否存在
if [ ! -f "$FRIDA_SERVER_LOCAL" ]; then
    echo -e "${RED}[!] 错误: 找不到 frida-server 文件: $FRIDA_SERVER_LOCAL${NC}"
    exit 1
fi

# 2. 检查设备连接
echo -e "${YELLOW}[*] 检查设备连接...${NC}"
DEVICE=$(adb devices | grep -w "device" | head -n 1)
if [ -z "$DEVICE" ]; then
    echo -e "${RED}[!] 错误: 未找到连接的 Android 设备${NC}"
    echo -e "${YELLOW}[*] 请确保设备已连接并启用 USB 调试${NC}"
    exit 1
fi
echo -e "${GREEN}[+] 设备已连接${NC}"

# 3. 杀掉旧的 frida-server 进程
echo -e "${YELLOW}[*] 检查并停止旧的 frida-server 进程...${NC}"
adb shell "su -c 'killall frida-server'" 2>/dev/null
adb shell "su -c 'pkill -9 frida-server'" 2>/dev/null
sleep 1
echo -e "${GREEN}[+] 已清理旧进程${NC}"

# 4. 上传 frida-server 到设备
echo -e "${YELLOW}[*] 上传 frida-server 到设备...${NC}"
adb push "$FRIDA_SERVER_LOCAL" "$FRIDA_SERVER_REMOTE"
if [ $? -ne 0 ]; then
    echo -e "${RED}[!] 错误: 上传 frida-server 失败${NC}"
    exit 1
fi
echo -e "${GREEN}[+] 上传成功${NC}"

# 5. 设置执行权限
echo -e "${YELLOW}[*] 设置执行权限...${NC}"
adb shell "su -c 'chmod 755 $FRIDA_SERVER_REMOTE'"
if [ $? -ne 0 ]; then
    echo -e "${RED}[!] 错误: 设置权限失败，请确保设备已 root${NC}"
    exit 1
fi
echo -e "${GREEN}[+] 权限设置成功${NC}"

# 6. 启动 frida-server（后台运行，使用自定义端口）
echo -e "${YELLOW}[*] 启动 frida-server (端口: ${FRIDA_PORT})...${NC}"
adb shell "su -c '$FRIDA_SERVER_REMOTE -l 0.0.0.0:${FRIDA_PORT} &'" &
sleep 2

# 7. 验证 frida-server 是否运行
echo -e "${YELLOW}[*] 验证 frida-server 状态...${NC}"
FRIDA_PID=$(adb shell "su -c 'pidof frida-server'")
if [ -z "$FRIDA_PID" ]; then
    echo -e "${RED}[!] 错误: frida-server 启动失败${NC}"
    exit 1
fi

echo -e "${GREEN}[+] frida-server 已启动 (PID: ${FRIDA_PID})${NC}"
echo -e "${GREEN}[+] 监听端口: ${FRIDA_PORT}${NC}"
echo ""
echo -e "${YELLOW}[*] 端口转发设置...${NC}"
adb forward tcp:${FRIDA_PORT} tcp:${FRIDA_PORT}
echo -e "${GREEN}[+] 端口转发已设置: localhost:${FRIDA_PORT} -> device:${FRIDA_PORT}${NC}"
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Frida Server 启动成功！${NC}"
echo -e "${GREEN}使用以下命令连接:${NC}"
echo -e "${YELLOW}  frida -H localhost:${FRIDA_PORT} -f com.xunmeng.pinduoduo${NC}"
echo -e "${YELLOW}或在 Python 脚本中使用:${NC}"
echo -e "${YELLOW}  device = frida.get_device_manager().add_remote_device('localhost:${FRIDA_PORT}')${NC}"
echo -e "${GREEN}========================================${NC}"
