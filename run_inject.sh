#!/system/bin/sh

# 切换到脚本所在目录
cd "$(dirname "$0")"

# 此脚本需在 Android 设备内部运行 (例如 /data/local/tmp 目录下)
# 格式化输出: 返回值|内容
# 0|Success Message
# Non-Zero|Error Message

PACKAGE_NAME="com.xunmeng.pinduoduo"
INJECT_TOOL="./arloinject"
SCRIPT_NAME="script.js"

# 获取进程 PID 的函数
get_pid() {
    pidof "$PACKAGE_NAME" 2>/dev/null | awk '{print $1}'
}

# 0. 检查是否已有 arloinject 进程在运行
if ps -ef | grep "arloinject" | grep -v "grep" > /dev/null; then
    echo "1|Inject process (arloinject) already running"
    exit 1
fi

# 1. 尝试获取 PID
PID=$(get_pid)

# 2. 如果未找到 PID，启动应用
if [ -z "$PID" ]; then
    # 使用 monkey 启动应用 (通用方法，无需知道 Activity)
    monkey -p "$PACKAGE_NAME" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
    
    sleep 10
    
    # 再次尝试获取 PID
    PID=$(get_pid)
    
    if [ -z "$PID" ]; then
        echo "2|Failed to launch app or find PID for $PACKAGE_NAME"
        exit 1
    fi
fi

# 3. 检查必要文件
if [ ! -f "$INJECT_TOOL" ]; then
    echo "3|Inject tool not found at $(pwd)/$INJECT_TOOL"
    exit 1
fi

if [ ! -f "$SCRIPT_NAME" ]; then
    # 仅作为警告，不退出，或者视情况而定
    # 这里假设脚本必须存在，或者 inject 工具支持远程/默认脚本
    # 如果必须存在则返回错误，这里改为警告但不退出，或者返回错误代码
    # 用户要求简单格式，最好是明确成功或失败
    echo "4|Script file $SCRIPT_NAME not found"
    exit 1
fi

# 确保 inject 有执行权限
chmod +x "$INJECT_TOOL"

# 4. 使用 nohup 后台执行注入
# 这里的 ./inject 需要对应当前目录
nohup $INJECT_TOOL -p "$PID" --script "$SCRIPT_NAME" > inject.log 2>&1 &

# 检查 nohup 启动状态（简单检查是否立即退出，但 nohup 是异步的，难确实知晓）
# 我们可以再次检查进程是否存在
sleep 1
if ps -ef | grep "arloinject" | grep -v "grep" > /dev/null; then
    echo "0|Injection started for PID $PID"
else
    echo "5|Failed to start injection process (check inject.log)"
    exit 1
fi
