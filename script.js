/**
 * 极致优化稳定版：基于 Hardcore 逻辑
 */
var lastCapturedData = null;

function solveHardcoreOptimized() {
    console.log("[*] Scan libc.so memory layout...");

    var memmoveAddr = null;

    // 1. 严格使用你跑通的模块遍历方式
    Process.enumerateModules().forEach(function(m) {
        if (m.name === "libc.so") {
            console.log("[+] Found libc.so base address: " + m.base);
            memmoveAddr = m.findExportByName("memmove");
        }
    });

    if (!memmoveAddr) {
        console.log("[-] Failed to locate memmove");
        return;
    }

    console.log("[+] Successfully locked target address: " + memmoveAddr);

    Interceptor.attach(memmoveAddr, {
        onEnter: function (args) {
            // 第一步：极速长度过滤（CPU 消耗极低）
            var len = args[2].toInt32();
            if (len < 30000 || len > 1000000) return; 

            // 第二步：内存特征码比对
            var src = args[1];
            try {
                // readU16 比 readU32 更快且能兼容更多情况
                if (src.readU16() === 0x227b) { // '{"'
                    // 第三步：异步确认逻辑
                    // 此时不进行字符串搜索，只标记命中
                    this.hit = true;
                    this.srcPtr = src;
                    this.len = len;
                }
            } catch (e) {}
        },
        onLeave: function (retval) {
            if (this.hit) {
                // 只有在确定是目标包时，才进行一次性的读写操作
                try {
                    var probe = this.srcPtr.readUtf8String(100);
                    if (probe.indexOf("goods") !== -1 || probe.indexOf("server_time") !== -1) {
                        console.log("\n[★] Successfully captured data with length: " + this.len);
                        
                        // 将数据暂存，不立刻打印到控制台，防止卡顿
                        lastCapturedData = this.srcPtr.readByteArray(this.len);
                        
                        // 异步保存到文件
                        saveToFile(lastCapturedData);
                    }
                } catch (e) {}
            }
        }
    });
}

function saveToFile(buffer) {
    // 使用文件流写入，避免大数据传输阻塞
    try {
        // 改为应用私有目录，避免权限问题
        // /data/data/com.xunmeng.pinduoduo/files/ 是常用的可写目录
        var path = "/data/data/com.xunmeng.pinduoduo/files/pdd_detail.json";
        var file = new File(path, "wb");
        file.write(buffer);
        file.flush();
        file.close();
        console.log("[√] Successfully saved data to: " + path);
    } catch (e) {
        console.log("[-] Failed to save data to files dir, trying cache dir: " + e);
        try {
             // 如果 files 失败，尝试 cache 目录
            var path2 = "/data/data/com.xunmeng.pinduoduo/cache/pdd_detail.json";
            var file2 = new File(path2, "wb");
            file2.write(buffer);
            file2.flush();
            file2.close();
            console.log("[√] Successfully saved data to: " + path2);
        } catch (e2) {
            console.log("[-] Failed to save data: " + e2);
        }
    }
}

solveHardcoreOptimized();
