import type { BaseResponse } from '../types/websocket';

type MessageHandler = (data: any) => void;

class WebSocketService {
  private ws: WebSocket | null = null;
  private url: string = 'ws://127.0.0.1:1001/api/unified/ws';
  private seq = 0;
  private pendingRequests = new Map<number, { resolve: (value: any) => void; reject: (reason?: any) => void; timer: any }>();
  private messageHandlers = new Set<MessageHandler>();
  public isConnected = false;
  private heartbeatInterval: any = null;
  private reconnectAttempt = 0;
  private maxReconnectAttempts = 5;
  private shouldReconnect = true;
  private connectPromise: Promise<void> | null = null;

  constructor() {
    // Singleton instance
  }

  connect(): Promise<void> {
    this.shouldReconnect = true;
    
    // If already connected, return resolved promise
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    // If connection is in progress, return the existing promise
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = new Promise((resolve, reject) => {
      try {
        // If there's an existing socket that is not CLOSED/CLOSING, close it first
        if (this.ws) {
            this.ws.close();
        }
        this.ws = new WebSocket(this.url);
      } catch (e) {
        this.connectPromise = null;
        reject(e);
        return;
      }

      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.isConnected = true;
        this.reconnectAttempt = 0;
        this.connectPromise = null;
        this.startHeartbeat();
        resolve();
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleMessage(data);
        } catch (e) {
          console.error('Failed to parse WebSocket message', e);
        }
      };

      this.ws.onclose = () => {
        console.log('WebSocket disconnected');
        this.isConnected = false;
        this.stopHeartbeat();
        this.cleanupPendingRequests();
        this.connectPromise = null; // Clear promise on close
        
        if (this.shouldReconnect && this.reconnectAttempt < this.maxReconnectAttempts) {
            const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempt), 30000);
            console.log(`Reconnecting in ${delay}ms... (Attempt ${this.reconnectAttempt + 1}/${this.maxReconnectAttempts})`);
            setTimeout(() => {
                this.reconnectAttempt++;
                this.connect().catch(e => console.error("Reconnect failed", e));
            }, delay);
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error', error);
        if (!this.isConnected && this.connectPromise) {
             // If error happens during connection attempt, reject the promise
             // However, usually onclose follows onerror, so we might want to let onclose handle it?
             // But if we want to fail fast for the initial await connect():
             // reject(error); 
             // Ideally we should wait for onclose.
        }
      };
    });

    return this.connectPromise;
  }

  disconnect() {
    this.shouldReconnect = false;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connectPromise = null;
  }

  async sendRequest<T = any>(type: string, data?: any): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not connected');
    }

    const seq = ++this.seq;
    const request = {
      type,
      seq,
      ...data,
    };

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingRequests.has(seq)) {
          this.pendingRequests.delete(seq);
          reject(new Error('Request timeout'));
        }
      }, 10000); // 10s timeout

      this.pendingRequests.set(seq, { resolve, reject, timer });
      this.ws?.send(JSON.stringify(request));
    });
  }

  private handleMessage(message: BaseResponse) {
    // Notify general listeners
    this.messageHandlers.forEach(handler => handler(message));

    // Handle request responses
    if (message.seq && this.pendingRequests.has(message.seq)) {
      const { resolve, reject, timer } = this.pendingRequests.get(message.seq)!;
      clearTimeout(timer);
      this.pendingRequests.delete(message.seq);

      if (message.code === 200) {
        resolve(message as any);
      } else {
        reject(new Error(message.msg || `Error code ${message.code}`));
      }
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
        // Send ping silently (don't reject if fails, just log)
        this.sendRequest('Ping').catch(e => console.debug('Ping failed', e));
    }, 30000); // 30s
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private cleanupPendingRequests() {
    this.pendingRequests.forEach(({ reject, timer }) => {
      clearTimeout(timer);
      reject(new Error('Connection closed'));
    });
    this.pendingRequests.clear();
  }

  addMessageHandler(handler: MessageHandler) {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }
}

export const wsService = new WebSocketService();
