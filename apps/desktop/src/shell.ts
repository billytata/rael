const WS_BASE_URL = 'ws://localhost:3001/ws';

export type ServerMessage =
  | { type: 'data'; session: string; data: string }
  | { type: 'presence'; count: number | null }
  | { type: 'status'; session: string; connected: boolean }
  | { type: 'error'; session: string; message: string };

type Listener = (msg: ServerMessage) => void;

export class MultiShellClient {
  private sockets = new Map<string, WebSocket>();
  private listeners = new Set<Listener>();
  private reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private closedSessions = new Set<string>();

  isConnected(sessionId: string): boolean {
    const ws = this.sockets.get(sessionId);
    return ws !== undefined && ws.readyState === WebSocket.OPEN;
  }

  connect(sessionId: string, project?: string): void {
    if (this.closedSessions.has(sessionId)) return;
    if (this.sockets.has(sessionId)) {
      const ws = this.sockets.get(sessionId);
      if (ws?.readyState === WebSocket.OPEN) {
        this.notify({ type: 'status', session: sessionId, connected: true });
        return;
      }
    }

    let clientId = localStorage.getItem('rael_client_id');
    if (!clientId) {
      clientId = 'client_' + Math.random().toString(36).substring(2) + Date.now().toString(36);
      localStorage.setItem('rael_client_id', clientId);
    }

    let url = `${WS_BASE_URL}?session=${encodeURIComponent(sessionId)}&client_id=${encodeURIComponent(clientId)}`;
    if (project) {
      url += `&project=${encodeURIComponent(project)}`;
    }
    const ws = new WebSocket(url);
    this.sockets.set(sessionId, ws);

    ws.onopen = () => {
      this.notify({ type: 'status', session: sessionId, connected: true });
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as any;
        if (msg.type === 'presence') {
          this.notify({ type: 'presence', count: msg.count });
        } else {
          this.notify({ ...msg, session: msg.session || sessionId });
        }
      } catch {}
    };

    ws.onclose = () => {
      this.sockets.delete(sessionId);
      this.notify({ type: 'status', session: sessionId, connected: false });
      this.notify({ type: 'presence', count: null });
      if (!this.closedSessions.has(sessionId)) {
        const timer = setTimeout(() => this.connect(sessionId, project), 3000);
        this.reconnectTimers.set(sessionId, timer);
      }
    };

    ws.onerror = () => {
      this.notify({ type: 'presence', count: null });
      ws.close();
    };
  }

  disconnect(sessionId: string): void {
    this.closedSessions.add(sessionId);
    const timer = this.reconnectTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(sessionId);
    }
    const ws = this.sockets.get(sessionId);
    if (ws) {
      ws.close();
      this.sockets.delete(sessionId);
    }
  }

  send(sessionId: string, data: string): void {
    const ws = this.sockets.get(sessionId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'input', data }));
    }
  }

  resize(sessionId: string, cols: number, rows: number): void {
    const ws = this.sockets.get(sessionId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'resize', cols, rows }));
    }
  }

  onMessage(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(msg: ServerMessage): void {
    this.listeners.forEach((cb) => cb(msg));
  }
}

export const shell = new MultiShellClient();
