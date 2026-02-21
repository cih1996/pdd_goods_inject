export interface BaseMessage {
  type: string;
  seq: number;
}

export interface BaseResponse<T = any> extends BaseMessage {
  code: number;
  msg?: string;
  data?: T;
}

// --- Login ---
export interface LoginRequest extends BaseMessage {
  type: 'Login';
  token: string;
}

export interface LoginResponse extends BaseResponse {
  type: 'Login';
}

// --- GetDeviceList ---
export interface DeviceInfo {
  deviceId: number;
  typ: number;
  uuid: string;
  version: string;
  brand: string;
  info: string; // JSON string
  createdAt: number;
  updatedAt: number;
  onlineTime: number;
  online: boolean;
  ip: string;
  status: number;
  deptId: number;
  buyUserId: number;
  tbShopId: number;
  tbProxyId: number;
  s5info: string;
}

export interface DeviceRecord {
  tbYunJiUserDeviceId: number;
  deviceId: number;
  createdAt: number;
  userId: number;
  expiresTime: number;
  buyType: number;
  yunjiUserGroupId: number;
  remark: string;
  deviceInfo: DeviceInfo;
}

export interface DeviceListResponseData {
  records: DeviceRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface GetDeviceListRequest extends BaseMessage {
  type: 'GetDeviceList';
  data: null;
}

export interface GetDeviceListResponse extends BaseResponse<DeviceListResponseData> {
  type: 'GetDeviceList';
}

// --- Heartbeat ---
export interface PingRequest extends BaseMessage {
  type: 'Ping';
}

export interface PingResponse extends BaseResponse {
  type: 'Ping';
  msg: 'pong';
}

// --- Download & Install App ---
export interface DownloadInstallAppRequest extends BaseMessage {
    type: 'downLoadInstallApp';
    data: {
        devices: number[];
        name: string;
        url: string;
        sha256?: string;
        install: boolean;
        receive: boolean;
    };
}

export interface DownloadInstallAppResponse extends BaseResponse<any> {
    type: 'downLoadInstallApp';
}

// --- Get Root ---
export interface GetRootRequest extends BaseMessage {
    type: 'getRoot';
    data: {
        deviceId: number;
        pkg: string;
    };
}

export interface GetRootResponse extends BaseResponse<any> {
    type: 'getRoot';
}

// --- Get User Files ---
export interface UserFile {
    addTime: number;
    delTime: number;
    fileId: number;
    fileName: string;
    hash: string;
    size: number;
    url: string;
    userId: number;
}

export interface GetUserFilesRequest extends BaseMessage {
    type: 'getUserFiles';
    data: {
        fileName: string;
    };
}

export interface GetUserFilesResponse extends BaseResponse<UserFile[]> {
    type: 'getUserFiles';
}

// --- Exec Shell ---
export interface ExecShellRequest extends BaseMessage {
    type: 'execShell';
    data: {
        deviceId: number;
        shell: string;
    };
}

export interface ExecShellResponse extends BaseResponse<any> {
    type: 'execShell';
}

// --- Get Download Progress ---
export interface GetDownloadProgressRequest extends BaseMessage {
    type: 'getDownloadProgress';
    data: {
        deviceId: number;
        id: string; // The download task ID returned from downLoadInstallApp (must be string)
    };
}

export interface GetDownloadProgressResponse extends BaseResponse<any> {
    type: 'getDownloadProgress';
}

// --- Upstream Message (Task ID Notification) ---
export interface UpstreamMessageData {
    data: {
        id: number;
        url: string;
        md5: string;
        install: boolean;
        // other fields
    };
    deviceId: number;
    msgType: number;
}

export interface UpstreamMessage extends BaseResponse<UpstreamMessageData> {
    type: 'UpstreamMessage';
}

// Union types for handling
export type WebSocketRequest = 
  | LoginRequest 
  | GetDeviceListRequest 
  | PingRequest
  | DownloadInstallAppRequest
  | GetRootRequest
  | GetUserFilesRequest
  | ExecShellRequest
  | GetDownloadProgressRequest;

export type WebSocketResponse = 
  | LoginResponse 
  | GetDeviceListResponse 
  | PingResponse
  | DownloadInstallAppResponse
  | GetRootResponse
  | GetUserFilesResponse
  | ExecShellResponse
  | GetDownloadProgressResponse
  | UpstreamMessage;
