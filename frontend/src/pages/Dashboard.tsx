import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { wsService } from '../api/ws';
import type { DeviceRecord, DeviceListResponseData, UserFile, GetDeviceListResponse } from '../types/websocket';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Smartphone, RefreshCw, Power, CheckSquare, Square, Download, Shield, Loader2, CheckCircle2, Circle, Play, Search, FileJson, AlertTriangle, Trash2, Award, Upload, Zap, Copy, UserCheck } from 'lucide-react';
import { Button } from '../components/ui/Button';

// Device action status state
type ActionStatus = 'idle' | 'downloading' | 'installing' | 'rooting' | 'injecting' | 'completed' | 'error' | 'fetching';

interface DeviceState {
  status: ActionStatus;
  progress: number;
  message?: string;
  downloadTaskId?: string | number;
  goodsDetail?: any; // Store fetched goods detail
  failureCount: number; // Track consecutive failures
  pddLoginInfo?: {
      access_token: string;
      uid: string;
      uin: string;
  };
}

export function Dashboard() {
  const [records, setRecords] = useState<DeviceRecord[]>([]);
  const [selectedDevices, setSelectedDevices] = useState<number[]>([]);
  const [deviceStates, setDeviceStates] = useState<Record<number, DeviceState>>({});
  const [loading, setLoading] = useState(false);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [goodsId, setGoodsId] = useState("541653412065"); // Default goods ID
  const [currentFetchIndex, setCurrentFetchIndex] = useState(0);
  const [fetchedData, setFetchedData] = useState<any>(null); // Global display for fetched data
  const [isFetching, setIsFetching] = useState(false);
  const [successCounts, setSuccessCounts] = useState<Record<number, number>>({});
  
  const navigate = useNavigate();

  // Load success counts from localStorage on mount
  useEffect(() => {
      const stored = localStorage.getItem('deviceSuccessCounts');
      if (stored) {
          try {
              setSuccessCounts(JSON.parse(stored));
          } catch (e) {}
      }
  }, []);

  // Save success counts to localStorage whenever it changes
  useEffect(() => {
      localStorage.setItem('deviceSuccessCounts', JSON.stringify(successCounts));
  }, [successCounts]);

  const incrementSuccessCount = (deviceId: number) => {
      setSuccessCounts(prev => ({
          ...prev,
          [deviceId]: (prev[deviceId] || 0) + 1
      }));
  };

  const clearAllCounts = () => {
      if (confirm("确定要清空所有设备的成功计数吗？")) {
          setSuccessCounts({});
          localStorage.removeItem('deviceSuccessCounts');
      }
  };

  // Helper to update device state
  const updateDeviceState = (deviceId: number, updates: Partial<DeviceState>) => {
      setDeviceStates(prev => ({
          ...prev,
          [deviceId]: { 
              ...(prev[deviceId] || { status: 'idle', progress: 0, failureCount: 0 }), 
              ...updates 
          }
      }));
  };

  // Helper: Inject a single device
  const injectDevice = async (deviceId: number): Promise<boolean> => {
      console.log(`Injecting device ${deviceId}...`);
      updateDeviceState(deviceId, { status: 'injecting', message: '正在注入...' });
      
      try {
          // 1. Force stop app first
          const stopCmd = 'am force-stop com.xunmeng.pinduoduo';
          await wsService.sendRequest<any>('execShell', {
              data: { deviceId, shell: stopCmd }
          });

          // 2. Execute inject script
          const cmd = 'su -c "chmod 777 /data/local/tmp/run_inject.sh && /data/local/tmp/run_inject.sh > /data/local/tmp/inject_result.log 2>&1; cat /data/local/tmp/inject_result.log"';
          console.log(`Sending execShell for ${deviceId}: ${cmd}`);
          
          const res = await wsService.sendRequest<any>('execShell', {
              data: { deviceId, shell: cmd }
          });
          
          let output = "";
          if (res.data) {
              if (Array.isArray(res.data)) {
                  const devResp = res.data.find((d: any) => d.deviceId === deviceId);
                  output = devResp ? devResp.data : "";
              } else if (res.data.data && typeof res.data.data === 'string') {
                  output = res.data.data;
              }
          }
          
          if (!output) {
               updateDeviceState(deviceId, { status: 'error', message: '无输出' });
               return false;
          }

          const parts = output.trim().split('|');
          const code = parts[0];
          const msg = parts.slice(1).join('|');

          if (code === '0') {
              updateDeviceState(deviceId, { status: 'completed', message: '注入成功: ' + msg });
              return true;
          } else {
              updateDeviceState(deviceId, { status: 'error', message: msg || output });
              return false;
          }

      } catch (e: any) {
          console.error(`Inject failed for ${deviceId}`, e);
          updateDeviceState(deviceId, { status: 'error', message: e.message || '注入请求失败' });
          return false;
      }
  };

  // Helper: Fetch goods for a single device
  const fetchGoodsForDevice = async (deviceId: number): Promise<any> => {
      updateDeviceState(deviceId, { status: 'fetching', message: '正在打开应用...' });
      try {
          // 0. Clean up previous result file
          const rmCmd = `su -c "rm -f /data/data/com.xunmeng.pinduoduo/files/pdd_detail.json"`;
          await wsService.sendRequest<any>('execShell', {
              data: { deviceId, shell: rmCmd }
          });

          // 1. Launch Pinduoduo with Goods ID
          const openCmd = `am start -a android.intent.action.VIEW -d "pinduoduo://com.xunmeng.pinduoduo/goods.html?goods_id=${goodsId}"`;
          await wsService.sendRequest<any>('execShell', {
              data: { deviceId, shell: openCmd }
          });

          // 2. Poll for result file (10 times, 1s interval)
          updateDeviceState(deviceId, { status: 'fetching', message: '等待数据...' });
          
          let attempts = 0;
          
          while (attempts < 10) {
              attempts++;
              // Read file content
              const catCmd = `su -c "cat /data/data/com.xunmeng.pinduoduo/files/pdd_detail.json"`;
              const res = await wsService.sendRequest<any>('execShell', {
                  data: { deviceId, shell: catCmd }
              });
              
              let content = "";
              if (res.data) {
                  if (Array.isArray(res.data)) {
                      const devResp = res.data.find((d: any) => d.deviceId === deviceId);
                      content = devResp ? devResp.data : "";
                  } else if (res.data.data && typeof res.data.data === 'string') {
                      content = res.data.data;
                  }
              }

              if (content && !content.includes("No such file") && !content.includes("Permission denied")) {
                   try {
                       const json = JSON.parse(content);
                       updateDeviceState(deviceId, { 
                           status: 'completed', 
                           message: '数据获取成功',
                           goodsDetail: json,
                           failureCount: 0 // Reset failure count on success
                       });
                       incrementSuccessCount(deviceId);
                       return json;
                   } catch (e) {
                       // Not valid JSON yet
                   }
              }
              
              // Wait 1s
              await new Promise(r => setTimeout(r, 1000));
          }
          
          throw new Error('超时: 未找到数据');

      } catch (e: any) {
          console.error(`Fetch goods failed for ${deviceId}`, e);
          throw e;
      }
  };

  // Main Action: Fetch Button Click Handler
  const handleSmartFetch = async () => {
      if (selectedDevices.length === 0) {
          alert("请先选择设备");
          return;
      }
      if (!goodsId) {
          alert("请输入商品ID");
          return;
      }
      if (isFetching) return;

      setIsFetching(true);
      
      // Determine which device to use (Round Robin)
      // Filter out devices that might have been unselected due to errors, 
      // but selectedDevices state should be accurate.
      // We need to pick one.
      
      let deviceIndex = currentFetchIndex % selectedDevices.length;
      let deviceId = selectedDevices[deviceIndex];
      
      // Move index for next time immediately
      setCurrentFetchIndex(prev => prev + 1);

      try {
          console.log(`Using device ${deviceId} (Index: ${deviceIndex}) for fetch`);
          
          // Try fetch
          try {
              const data = await fetchGoodsForDevice(deviceId);
              setFetchedData(data); // Update global display
              
              // Auto download
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `pdd_goods_${goodsId}_device_${deviceId}.json`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);

          } catch (e) {
              console.warn(`Fetch failed for device ${deviceId}`, e);
            throw e;
          }

      } catch (e: any) {
          console.error(`Smart fetch failed for device ${deviceId}`, e);
          
          // Handle Failure Count
          const currentFailures = (deviceStates[deviceId]?.failureCount || 0) + 1;
          updateDeviceState(deviceId, { 
              status: 'error', 
              message: `失败 (${currentFailures}/3): ${e.message}`,
              failureCount: currentFailures
          });

          if (currentFailures >= 3) {
              // Strike out
              console.warn(`Device ${deviceId} failed 3 times. Removing from selection.`);
              toggleSelection(deviceId); // Uncheck
              updateDeviceState(deviceId, { message: '已禁用 (连续失败3次)' });
          }
      } finally {
          setIsFetching(false);
      }
  };

  const handleBulkInject = async () => {
      if (selectedDevices.length === 0) return;
      for (const deviceId of selectedDevices) {
          await injectDevice(deviceId);
      }
  };

  const handleRoot = async () => {
      if (selectedDevices.length === 0) {
          alert("请先选择设备");
          return;
      }
      
      for (const deviceId of selectedDevices) {
          updateDeviceState(deviceId, { status: 'rooting', message: '正在请求Root...' });
          try {
              await wsService.sendRequest('getRoot', { 
                  data: { deviceId, pkg: 'com.xunmeng.pinduoduo' } 
              });
              updateDeviceState(deviceId, { status: 'completed', message: 'Root请求已发送' });
          } catch (e: any) {
              console.error(`Root failed for ${deviceId}`, e);
              updateDeviceState(deviceId, { status: 'error', message: e.message || 'Root失败' });
          }
      }
  };

  const handleUpload = async () => {
      if (selectedDevices.length === 0) {
          alert("请先选择设备");
          return;
      }
      
      const url = prompt("请输入APK下载地址:");
      if (!url) return;
      
      setBulkActionLoading(true);
      try {
          // Send request for all selected devices at once (or one by one if API requires)
          // The API definition says 'devices: number[]', so it supports bulk.
          await wsService.sendRequest('downLoadInstallApp', {
              data: {
                  devices: selectedDevices,
                  name: 'pinduoduo_inject_update.apk', 
                  url: url,
                  install: true,
                  receive: true
              }
          });
          alert("安装任务已提交");
      } catch (e: any) {
          alert("任务提交失败: " + e.message);
      } finally {
          setBulkActionLoading(false);
      }
  };

  const checkLoginStatus = async (deviceId: number) => {
       try {
           const cmd = 'su -c "cat /data/data/com.xunmeng.pinduoduo/files/pinUserFile"';
           const res = await wsService.sendRequest<any>('execShell', {
               data: { deviceId, shell: cmd }
           });
           
           let output = "";
           if (res.data) {
               if (Array.isArray(res.data)) {
                    const devResp = res.data.find((d: any) => d.deviceId === deviceId);
                    output = devResp ? devResp.data : "";
               } else if (res.data.data && typeof res.data.data === 'string') {
                    output = res.data.data;
               }
           }
           
           if (output && !output.includes("No such file") && !output.includes("Permission denied")) {
                try {
                    const json = JSON.parse(output);
                    if (json.uid && json.access_token) {
                         updateDeviceState(deviceId, { pddLoginInfo: json });
                    } else {
                         updateDeviceState(deviceId, { pddLoginInfo: undefined });
                    }
                } catch (e) {
                     // Parse error
                }
           }
       } catch (e) {
           // ignore
       }
  };

  const checkInjectionStatus = async (deviceId: number) => {
       try {
           const cmd = 'ps -ef | grep arloinject | grep -v grep';
           const res = await wsService.sendRequest<any>('execShell', {
               data: { deviceId, shell: cmd }
           });
           
           let output = "";
           if (res.data) {
               if (Array.isArray(res.data)) {
                    const devResp = res.data.find((d: any) => d.deviceId === deviceId);
                    output = devResp ? devResp.data : "";
               } else if (res.data.data && typeof res.data.data === 'string') {
                    output = res.data.data;
               }
           }
           
           if (output && output.includes('arloinject')) {
               updateDeviceState(deviceId, { status: 'completed', message: '已Hook (运行中)' });
           }
       } catch (e) {
           // ignore
       }
       
       // Also check login status
       checkLoginStatus(deviceId);
  };

  const waitForDownloadTask = (deviceId: number, url: string, timeoutMs = 10000): Promise<string> => {
    return new Promise((resolve, reject) => {
        // Fallback: wait for UpstreamMessage if direct response doesn't contain ID (unlikely but safe)
        const cleanup = wsService.addMessageHandler((msg: any) => {
            if (msg.type === 'UpstreamMessage' && msg.data && msg.data.deviceId === deviceId) {
                const innerData = msg.data.data;
                if (innerData && innerData.url === url && innerData.id) {
                    cleanup();
                    resolve(String(innerData.id));
                }
            }
        });
        
        setTimeout(() => {
            cleanup();
            reject(new Error("等待下载任务ID超时"));
        }, timeoutMs);
    });
  };

  const monitorDownloadProgress = async (deviceId: number, taskId: string) => {
      let status = 0;
      let attempts = 0;
      while (status !== 3 && attempts < 60) { // Max 60s
          attempts++;
          try {
              const res = await wsService.sendRequest<any>('getDownloadProgress', {
                  data: { deviceId, id: taskId }
              });
              
              if (res.data && res.data.data) {
                  const progressData = res.data.data;
                  status = progressData.status; // 3 = success
                  // progressData.process is 0-1
                  updateDeviceState(deviceId, { 
                      status: 'downloading', 
                      progress: Math.floor((progressData.process || 0) * 100),
                      message: `下载中 ${(progressData.process || 0) * 100}%`
                  });
                  
                  if (status === 3) {
                      return progressData.path; // Return the path on device
                  }
              }
          } catch (e) {
              console.warn("Progress check failed", e);
          }
          await new Promise(r => setTimeout(r, 1000));
      }
      throw new Error("下载超时或失败");
  };

  const handleOneClickSetup = async () => {
      if (selectedDevices.length === 0) {
          alert("请先选择设备");
          return;
      }
      
      setBulkActionLoading(true);
      
      // 1. Get File List
      let fileList: UserFile[] = [];
      try {
          const res = await wsService.sendRequest<any>('getUserFiles', { data: { fileName: '' } });
          if (res.data) {
              fileList = res.data;
          }
      } catch (e) {
          alert("获取文件列表失败");
          setBulkActionLoading(false);
          return;
      }
      
      const findLatestFile = (name: string) => {
          return fileList
            .filter(f => f.fileName === name)
            .sort((a, b) => b.addTime - a.addTime)[0];
      };
      
      const filesToSync = [
          findLatestFile('script.js'),
          findLatestFile('run_inject.sh'),
          findLatestFile('arloinject')
      ].filter(Boolean) as UserFile[];
      
      if (filesToSync.length === 0) {
          alert("未找到必要的环境文件 (script.js, run_inject.sh, arloinject)");
          setBulkActionLoading(false);
          return;
      }

      for (const deviceId of selectedDevices) {
          try {
             // 2. Root (com.android.shell)
             updateDeviceState(deviceId, { status: 'rooting', message: '请求Shell Root...' });
             await wsService.sendRequest('getRoot', { 
                 data: { deviceId, pkg: 'com.android.shell' } 
             });
             await new Promise(r => setTimeout(r, 2000));
             
             // 3. Download & Move Files
             for (const file of filesToSync) {
                 updateDeviceState(deviceId, { status: 'downloading', message: `下载 ${file.fileName}...`, progress: 0 });
                 
                 // Start download request
                 const reqPromise = wsService.sendRequest<any>('downLoadInstallApp', {
                     data: {
                         devices: [deviceId],
                         name: file.fileName,
                         url: file.url,
                         install: false,
                         receive: true,
                         sha256: file.hash
                     }
                 });

                 const res = await reqPromise;
                 let taskId = "";
                 
                 // Try to get ID from response directly
                 if (res.data && res.data.data && res.data.data.id) {
                     taskId = String(res.data.data.id);
                 } else if (res.data && res.data.id) {
                     taskId = String(res.data.id);
                 }

                 if (!taskId) {
                      throw new Error(`无法获取 ${file.fileName} 的下载任务ID`);
                 }
                 
                 console.log(`Task ID for ${file.fileName} on ${deviceId}: ${taskId}`);
                 
                 // Monitor progress
                 const downloadPath = await monitorDownloadProgress(deviceId, taskId);
                 
                 // 4. Move to /data/local/tmp
                 updateDeviceState(deviceId, { status: 'installing', message: `部署 ${file.fileName}...` });
                 const moveCmd = `su -c "mv ${downloadPath} /data/local/tmp/"`;
                 await wsService.sendRequest('execShell', { data: { deviceId, shell: moveCmd } });
                 
                 // 5. Chmod
                 const chmodCmd = `su -c "chmod 777 /data/local/tmp/${file.fileName}"`;
                 await wsService.sendRequest('execShell', { data: { deviceId, shell: chmodCmd } });
             }
             
             updateDeviceState(deviceId, { status: 'completed', message: '环境部署完成' });
             
          } catch (e: any) {
              console.error(`Setup failed for ${deviceId}`, e);
              updateDeviceState(deviceId, { status: 'error', message: `部署失败: ${e.message}` });
          }
      }
      
      setBulkActionLoading(false);
  };

  const fetchDevices = async () => {
    setLoading(true);
    try {
       const res = await wsService.sendRequest<GetDeviceListResponse>('GetDeviceList', { data: null });
       if (res && res.data && res.data.records) {
         setRecords(res.data.records);
         res.data.records.forEach(r => checkInjectionStatus(r.deviceId));
       } else if (res && (res as any).records) {
         setRecords((res as any).records);
         (res as any).records.forEach((r: any) => checkInjectionStatus(r.deviceId));
       }
    } catch (e) {
       console.error("Failed to fetch devices", e);
    } finally {
       setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
        if (!wsService.isConnected) {
            const token = localStorage.getItem('api_token');
            if (!token) {
                navigate('/');
                return;
            }
            try {
                await wsService.connect();
                await wsService.sendRequest('Login', { token });
            } catch (e) {
                console.error("Re-login failed", e);
                navigate('/');
                return;
            }
        }
        fetchDevices();
    };
    init();
  }, [navigate]);

  const handleLogout = () => {
      wsService.disconnect();
      localStorage.removeItem('api_token');
      navigate('/');
  };

  const toggleSelection = (deviceId: number) => {
    setSelectedDevices(prev => 
      prev.includes(deviceId) ? prev.filter(id => id !== deviceId) : [...prev, deviceId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedDevices.length === records.length) {
      setSelectedDevices([]);
    } else {
      setSelectedDevices(records.map(r => r.deviceId));
    }
  };

  const getStatusIcon = (state?: DeviceState) => {
      if (!state || state.status === 'idle') return null;
      switch (state.status) {
          case 'downloading':
             // Progress circle for downloading
             return (
               <div className="relative w-4 h-4 mr-1">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-neutral-700"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="text-blue-500 transition-all duration-300 ease-out"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeDasharray={`${state.progress || 0}, 100`}
                    />
                  </svg>
               </div>
             );
          case 'installing':
          case 'rooting':
          case 'injecting':
          case 'fetching':
              return <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />;
          case 'completed':
              return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
          case 'error':
              return <AlertTriangle className="w-4 h-4 text-red-500" />;
          default:
              return null;
      }
  };

  const handleDownloadCache = async (e: React.MouseEvent, state: DeviceState, deviceId: number) => {
      e.stopPropagation(); // Prevent card selection toggle
      
      try {
          // Read file content directly from device
          const catCmd = `su -c "cat /data/data/com.xunmeng.pinduoduo/files/pdd_detail.json"`;
          const res = await wsService.sendRequest<any>('execShell', {
              data: { deviceId, shell: catCmd }
          });
          
          let content = "";
          if (res.data) {
              if (Array.isArray(res.data)) {
                  const devResp = res.data.find((d: any) => d.deviceId === deviceId);
                  content = devResp ? devResp.data : "";
              } else if (res.data.data && typeof res.data.data === 'string') {
                  content = res.data.data;
              }
          }

          if (content && !content.includes("No such file") && !content.includes("Permission denied")) {
               try {
                   // Validate JSON before download
                   const json = JSON.parse(content);
                   
                   const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
                   const url = URL.createObjectURL(blob);
                   const a = document.createElement('a');
                   a.href = url;
                   a.download = `pdd_goods_${goodsId}_device_${deviceId}_cache.json`;
                   document.body.appendChild(a);
                   a.click();
                   document.body.removeChild(a);
                   URL.revokeObjectURL(url);
               } catch (e) {
                   alert("缓存文件损坏或非有效JSON");
               }
          } else {
              alert("未找到缓存文件");
          }
      } catch (e) {
          console.error("Failed to download cache", e);
          alert("获取缓存失败");
      }
  };

  return (
    <div className="h-[calc(100vh-100px)] flex flex-col gap-4">
       {/* Header Actions */}
       <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-neutral-900/50 p-4 rounded-lg border border-neutral-800">
         <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold tracking-tight text-white">设备管理</h1>
            <Button onClick={fetchDevices} variant="secondary" size="sm" disabled={loading} className="text-xs">
                <RefreshCw className={`w-3 h-3 mr-2 ${loading ? 'animate-spin' : ''}`} />
                刷新列表
            </Button>
         </div>
         
         <div className="flex items-center gap-2 flex-wrap">
             {/* Global Controls */}
            <div className="flex items-center gap-2">
                <div className="flex items-center bg-neutral-800 rounded px-3 py-1.5 border border-neutral-700">
                    <Search className="w-4 h-4 text-neutral-400 mr-2" />
                    <input 
                        type="text" 
                        value={goodsId}
                        onChange={(e) => setGoodsId(e.target.value)}
                        placeholder="商品 ID"
                        className="bg-transparent border-none text-sm text-white focus:outline-none w-32 font-mono"
                    />
                </div>
                
                <Button 
                    onClick={handleSmartFetch} 
                    disabled={isFetching || selectedDevices.length === 0}
                    variant="primary" 
                    size="sm" 
                    className="bg-blue-600 hover:bg-blue-500 text-white border-none shadow-lg shadow-blue-900/20"
                >
                    {isFetching ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileJson className="w-4 h-4 mr-2" />}
                    获取详情 (轮询)
                </Button>

                <Button 
                    onClick={handleBulkInject} 
                    disabled={selectedDevices.length === 0}
                    variant="secondary" 
                    size="sm" 
                    className="bg-emerald-600 hover:bg-emerald-500 text-white border-none shadow-lg shadow-emerald-900/20"
                >
                    <Play className="w-4 h-4 mr-2" />
                    批量注入
                </Button>

                <Button 
                    onClick={handleOneClickSetup} 
                    disabled={selectedDevices.length === 0 || bulkActionLoading}
                    variant="secondary" 
                    size="sm" 
                    className="bg-purple-600 hover:bg-purple-500 text-white border-none shadow-lg shadow-purple-900/20"
                >
                    <Zap className="w-4 h-4 mr-2" />
                    一键环境部署
                </Button>

                <Button 
                    onClick={clearAllCounts} 
                    variant="ghost" 
                    size="sm" 
                    className="text-neutral-400 hover:text-white"
                    title="清空计数"
                >
                    <Trash2 className="w-4 h-4" />
                </Button>
            </div>

            <div className="w-px h-6 bg-neutral-700 mx-2" />

            <Button onClick={handleLogout} variant="ghost" size="sm" className="text-red-400 hover:text-red-300 hover:bg-red-950/30">
                <Power className="w-4 h-4 mr-2" />
                退出
            </Button>
         </div>
       </div>
       
       {/* Main Layout */}
       <div className="flex-1 grid grid-cols-12 gap-6 min-h-0">
          
          {/* Left: Device List */}
          <div className="col-span-4 flex flex-col gap-4 min-h-0">
              <div className="flex items-center justify-between px-2">
                  <h2 className="text-sm font-semibold text-neutral-400">设备列表 ({records.length})</h2>
                  {records.length > 0 && (
                    <button 
                        onClick={toggleSelectAll}
                        className="flex items-center gap-2 text-xs text-neutral-500 hover:text-white transition-colors"
                    >
                        {selectedDevices.length === records.length ? <CheckSquare className="w-3 h-3" /> : <Square className="w-3 h-3" />}
                        全选 ({selectedDevices.length})
                    </button>
                  )}
              </div>
              
              <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-thin scrollbar-thumb-neutral-700 scrollbar-track-transparent">
                  {records.map(record => {
                     const device = record.deviceInfo;
                     const isOnline = device.online;
                     const isSelected = selectedDevices.includes(record.deviceId);
                     const state = deviceStates[record.deviceId];
                     
                     let modelName = device.brand || '未知设备';
                     try {
                        const infoObj = JSON.parse(device.info);
                        if (infoObj.model) modelName = infoObj.model;
                     } catch (e) {}

                     return (
                         <div 
                            key={record.deviceId} 
                            onClick={() => toggleSelection(record.deviceId)}
                            className={`
                                relative p-3 rounded-lg border transition-all cursor-pointer select-none
                                ${isSelected 
                                    ? 'bg-indigo-950/30 border-indigo-500/50 ring-1 ring-indigo-500/30' 
                                    : 'bg-neutral-900/40 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-800/50'}
                            `}
                         >
                            <div className="flex items-start justify-between mb-2">
                                <div className="flex items-center gap-2">
                                    <Smartphone className={`w-4 h-4 ${isOnline ? 'text-emerald-500' : 'text-neutral-600'}`} />
                                    <span className="font-medium text-sm text-neutral-200 truncate max-w-[120px]" title={modelName}>{modelName}</span>
                                </div>
                                {isSelected ? (
                                    <CheckSquare className="w-4 h-4 text-indigo-400" />
                                ) : (
                                    <Square className="w-4 h-4 text-neutral-600" />
                                )}
                            </div>
                            
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between text-xs text-neutral-500">
                                    <span className="font-mono">{device.deviceId}</span>
                                    <span className={isOnline ? 'text-emerald-500/80' : 'text-neutral-600'}>{isOnline ? '在线' : '离线'}</span>
                                </div>
                                
                                {state?.pddLoginInfo && (
                                   <div className="flex items-center gap-1 mt-1 text-xs text-purple-400 bg-purple-900/10 px-1.5 py-0.5 rounded border border-purple-800/30 cursor-pointer hover:bg-purple-900/20"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            const info = state.pddLoginInfo;
                                            if (info) {
                                                const tokenStr = `${info.uid}----${info.access_token}`;
                                                navigator.clipboard.writeText(tokenStr);
                                                alert("已复制 Token:\n" + tokenStr);
                                            }
                                        }}
                                        title="点击复制 Token"
                                   >
                                       <UserCheck className="w-3 h-3" />
                                       <span className="truncate max-w-[100px]">UID: {state.pddLoginInfo.uid}</span>
                                       <Copy className="w-3 h-3 ml-auto opacity-50" />
                                   </div>
                                )}

                                <div className="flex items-center justify-between mt-1">
                                    {(successCounts[record.deviceId] || 0) > 0 ? (
                                        <div className="flex items-center gap-1 text-xs text-yellow-500/80">
                                            <Award className="w-3 h-3" />
                                            <span>成功: {successCounts[record.deviceId]} 次</span>
                                        </div>
                                    ) : (
                                        <div></div> // Spacer
                                    )}
                                    <button 
                                        onClick={(e) => handleDownloadCache(e, state, record.deviceId)}
                                        className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 bg-blue-900/20 px-1.5 py-0.5 rounded border border-blue-800/50"
                                        title="下载缓存数据"
                                    >
                                        <Download className="w-3 h-3" />
                                        缓存
                                    </button>
                                </div>
                                
                                {state && state.status !== 'idle' && (
                                   <div className={`mt-2 p-2 rounded bg-black/20 text-xs flex items-center gap-2 ${state.status === 'error' ? 'text-red-400' : 'text-blue-400'}`}>
                                       {getStatusIcon(state)}
                                       <span className="truncate flex-1" title={state.message}>{state.message}</span>
                                   </div>
                                )}
                            </div>
                         </div>
                     );
                  })}
                  
                  {records.length === 0 && !loading && (
                     <div className="flex flex-col items-center justify-center py-10 text-neutral-500">
                         <Smartphone className="w-8 h-8 mb-2 opacity-20" />
                         <span className="text-sm">暂无设备</span>
                     </div>
                  )}
              </div>
          </div>

          {/* Right: Content Display */}
          <div className="col-span-8 flex flex-col min-h-0 bg-neutral-900/30 rounded-xl border border-neutral-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-900/50 flex items-center justify-between">
                  <h2 className="font-semibold text-sm text-neutral-300 flex items-center gap-2">
                      <FileJson className="w-4 h-4 text-blue-500" />
                      数据预览
                  </h2>
                  {fetchedData && (
                      <span className="text-xs text-neutral-500 font-mono">
                          Size: {JSON.stringify(fetchedData).length} bytes
                      </span>
                  )}
              </div>
              
              <div className="flex-1 overflow-auto p-4 bg-[#0d1117]">
                  {fetchedData ? (
                      <pre className="text-xs font-mono text-emerald-400 whitespace-pre-wrap break-all leading-relaxed">
                          {JSON.stringify(fetchedData, null, 2)}
                      </pre>
                  ) : (
                      <div className="h-full flex flex-col items-center justify-center text-neutral-600 gap-3">
                          <FileJson className="w-12 h-12 opacity-20" />
                          <p className="text-sm">在左侧选择设备并点击 "获取详情" 查看数据</p>
                      </div>
                  )}
              </div>
          </div>
          
       </div>
    </div>
  )
}
