#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import frida
import sys
import argparse
import os
import subprocess
import time

# 默认目标应用
TARGET_APP = "com.xunmeng.pinduoduo"
SCRIPT_FILE = "script.js"


def get_pid_via_adb(package_name):
    """通过 adb shell 获取应用进程 ID"""
    try:
        # 使用 pidof 命令获取 PID
        result = subprocess.run(
            ['adb', 'shell', f'pidof {package_name}'],
            capture_output=True,
            text=True,
            timeout=5
        )
        
        if result.returncode == 0 and result.stdout.strip():
            # pidof 可能返回多个 PID，取第一个
            pid = result.stdout.strip().split()[0]
            return int(pid)
        
        return None
    except Exception as e:
        print(f"[!] 获取 PID 失败: {e}")
        return None


def launch_app_via_adb(package_name):
    """通过 adb shell 启动应用"""
    try:
        print(f"[*] 正在启动应用 {package_name}...")
        
        # 使用 monkey 启动应用
        result = subprocess.run(
            ['adb', 'shell', f'monkey -p {package_name} -c android.intent.category.LAUNCHER 1'],
            capture_output=True,
            text=True,
            timeout=10
        )
        
        if result.returncode == 0:
            print("[+] 应用启动命令已执行")
            return True
        else:
            print(f"[!] 启动应用失败: {result.stderr}")
            return False
            
    except Exception as e:
        print(f"[!] 启动应用时发生错误: {e}")
        return False


def on_message(message, data):
    """处理来自 Frida 脚本的消息"""
    if message['type'] == 'send':
        print(f"[*] {message['payload']}")
    elif message['type'] == 'error':
        print(f"[!] Error: {message['stack']}")


def main():
    parser = argparse.ArgumentParser(description=f'Frida 注入工具 - 目标应用: {TARGET_APP}')
    parser.add_argument('-p', '--pid', type=int, help='目标进程 ID (可选，不指定则自动获取)')
    parser.add_argument('-s', '--script', default=SCRIPT_FILE, help=f'Frida 脚本文件 (默认: {SCRIPT_FILE})')
    parser.add_argument('--no-launch', action='store_true', help='如果应用未运行，不自动启动')
    parser.add_argument('--port', type=int, default=27043, help='Frida server 端口 (默认: 27043)')
    parser.add_argument('--host', default='localhost', help='Frida server 主机 (默认: localhost)')
    
    args = parser.parse_args()
    
    # 检查脚本文件是否存在
    script_path = os.path.join(os.path.dirname(__file__), args.script)
    if not os.path.exists(script_path):
        print(f"[!] 错误: 脚本文件 '{script_path}' 不存在")
        sys.exit(1)
    
    # 获取进程 ID
    pid = args.pid
    
    if pid is None:
        print(f"[*] 正在获取 {TARGET_APP} 的进程 ID...")
        pid = get_pid_via_adb(TARGET_APP)
        
        if pid is None:
            if args.no_launch:
                print(f"[!] 应用未运行且已禁用自动启动")
                sys.exit(1)
            
            # 尝试启动应用
            if not launch_app_via_adb(TARGET_APP):
                print("[!] 无法启动应用")
                sys.exit(1)
            
            # 等待应用启动
            print("[*] 等待应用启动...")
            time.sleep(10)
            
            # 再次尝试获取 PID
            pid = get_pid_via_adb(TARGET_APP)
            
            if pid is None:
                print(f"[!] 无法获取 {TARGET_APP} 的进程 ID")
                sys.exit(1)
    
    print(f"[+] 目标进程 ID: {pid}")
    
    # 读取 Frida 脚本
    with open(script_path, 'r', encoding='utf-8') as f:
        script_code = f.read()
    
    try:
        print(f"[*] 正在连接到 Frida Server ({args.host}:{args.port})...")
        
        # 连接到远程设备（自定义端口）
        device = frida.get_device_manager().add_remote_device(f'{args.host}:{args.port}')
        print(f"[+] 已连接到设备: {device}")
        
        print(f"[*] 正在附加到进程 {pid}...")
        
        # 通过设备附加到进程
        session = device.attach(pid)
        print(f"[+] 成功附加到进程 {pid}")
        
        # 创建脚本
        script = session.create_script(script_code)
        script.on('message', on_message)
        
        # 加载脚本
        script.load()
        print(f"[+] 脚本已加载: {args.script}")
        print("[*] 按 Ctrl+C 退出...\n")
        
        # 保持运行
        sys.stdin.read()
        
    except frida.ProcessNotFoundError:
        print(f"[!] 错误: 找不到进程 ID {pid}")
        sys.exit(1)
    except frida.ServerNotRunningError:
        print("[!] 错误: Frida 服务未运行，请确保设备上已启动 frida-server")
        sys.exit(1)
    except KeyboardInterrupt:
        print("\n[*] 正在退出...")
        sys.exit(0)
    except Exception as e:
        print(f"[!] 发生错误: {e}")
        sys.exit(1)


if __name__ == '__main__':
    main()
