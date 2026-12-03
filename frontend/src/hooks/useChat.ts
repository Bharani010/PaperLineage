import { useCallback, useEffect, useRef, useState } from 'react';
import { getWsUrl } from '../api';
import type { ChatMessage } from '../types';

type Status = 'disconnected' | 'connecting' | 'connected' | 'error' | 'waking';
type ServerMessage = { chunk?: string; done?: boolean; sources?: string[]; error?: string };

const MAX_RETRIES = 10;
const BASE_DELAY_MS = 3000;
const RESPONSE_WAIT_MS = 70000;

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<Status>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const responseTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const retryCount = useRef(0);
  const mounted = useRef(false);
  const waking = useRef(false);
  const connectRef = useRef<() => void>(() => {});

  const clearResponseTimer = useCallback(() => {
    if (responseTimer.current) clearInterval(responseTimer.current);
    responseTimer.current = null;
  }, []);

  const finishAssistant = useCallback((id: string, content: string) => {
    clearResponseTimer();
    setMessages((prev) => prev.map((message) => message.id === id
      ? { ...message, content, streaming: false }
      : message));
  }, [clearResponseTimer]);

  const attachHandlers = useCallback((ws: WebSocket) => {
    ws.onopen = () => {
      if (!mounted.current || wsRef.current !== ws) return;
      retryCount.current = 0;
      setStatus('connected');
    };

    ws.onmessage = (event) => {
      let data: ServerMessage;
      try {
        data = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        clearResponseTimer();
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role !== 'assistant' || !last.streaming) return prev;
          return [...prev.slice(0, -1), {
            ...last,
            streaming: false,
            content: 'The backend returned an unreadable response. Please reconnect and try again.',
          }];
        });
        return;
      }

      if (typeof data.chunk === 'string') {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && last.streaming) {
            return [...prev.slice(0, -1), { ...last, content: last.content + data.chunk }];
          }
          return prev;
        });
      } else if (data.done) {
        clearResponseTimer();
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && last.streaming) {
            return [...prev.slice(0, -1), { ...last, streaming: false, sources: data.sources ?? [] }];
          }
          return prev;
        });
      } else if (data.error) {
        clearResponseTimer();
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && last.streaming) {
            return [...prev.slice(0, -1), { ...last, streaming: false, content: `Error: ${data.error}` }];
          }
          return prev;
        });
      }
    };

    ws.onerror = () => {
      if (mounted.current && wsRef.current === ws) setStatus('error');
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      if (!mounted.current) return;
      clearResponseTimer();

      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role !== 'assistant' || !last.streaming) return prev;
        return [...prev.slice(0, -1), {
          ...last,
          streaming: false,
          content: last.content || 'The chat connection closed before a response arrived. Please try again.',
        }];
      });

      retryCount.current += 1;
      if (retryCount.current < MAX_RETRIES) {
        setStatus('disconnected');
        const delay = BASE_DELAY_MS * Math.pow(2, Math.min(retryCount.current - 1, 4));
        reconnectTimer.current = setTimeout(() => connectRef.current(), delay);
      } else {
        setStatus('error');
      }
    };

    wsRef.current = ws;
  }, [clearResponseTimer]);

  const connect = useCallback(() => {
    if (!mounted.current) return;
    const currentSocket = wsRef.current;
    if (currentSocket && (currentSocket.readyState === WebSocket.OPEN
      || currentSocket.readyState === WebSocket.CONNECTING)) return;
    if (waking.current) return;
    if (retryCount.current >= MAX_RETRIES) {
      setStatus('error');
      return;
    }

    const openSocket = () => {
      if (!mounted.current) return;
      const current = wsRef.current;
      if (current && (current.readyState === WebSocket.OPEN
        || current.readyState === WebSocket.CONNECTING)) return;
      setStatus('connecting');
      try {
        attachHandlers(new WebSocket(getWsUrl()));
      } catch {
        setStatus('error');
      }
    };

    const base = import.meta.env.VITE_API_BASE_URL ?? '';
    if (retryCount.current === 0 && base) {
      waking.current = true;
      setStatus('waking');
      fetch(`${base}/api/health`, { signal: AbortSignal.timeout(60000) })
        .catch(() => undefined)
        .finally(() => {
          waking.current = false;
          openSocket();
        });
      return;
    }
    openSocket();
  }, [attachHandlers]);

  useEffect(() => { connectRef.current = connect; }, [connect]);

  useEffect(() => {
    mounted.current = true;
    connect();
    return () => {
      mounted.current = false;
      waking.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      clearResponseTimer();
      reconnectTimer.current = null;
      const socket = wsRef.current;
      wsRef.current = null;
      socket?.close();
    };
  }, [connect, clearResponseTimer]);

  const sendMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: trimmed };
    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(), role: 'assistant', content: '', streaming: true,
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    const send = () => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ message: trimmed }));
        return true;
      }
      return false;
    };

    if (send()) return;

    retryCount.current = 0;
    connect();
    clearResponseTimer();
    const deadline = Date.now() + RESPONSE_WAIT_MS;
    responseTimer.current = setInterval(() => {
      if (send()) {
        clearResponseTimer();
      } else if (!mounted.current || Date.now() >= deadline) {
        finishAssistant(assistantMsg.id,
          'The backend did not connect in time. Check the API URL and try reconnecting.');
      }
    }, 500);
  }, [connect, clearResponseTimer, finishAssistant]);

  const clearMessages = useCallback(() => setMessages([]), []);

  const reconnect = useCallback(() => {
    if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    reconnectTimer.current = null;
    clearResponseTimer();
    retryCount.current = 0;
    const socket = wsRef.current;
    wsRef.current = null;
    socket?.close();
    setStatus('connecting');
    connect();
  }, [connect, clearResponseTimer]);

  return { messages, status, sendMessage, clearMessages, reconnect };
}
