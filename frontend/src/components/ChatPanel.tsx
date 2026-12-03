import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { ChatMessage } from '../types';

type WsStatus = 'disconnected' | 'connecting' | 'connected' | 'error' | 'waking';

interface Props {
  messages: ChatMessage[];
  status: WsStatus;
  onSend: (text: string) => void;
  onClear: () => void;
  onReconnect: () => void;
}

export function ChatPanel({ messages, status, onSend, onClear, onReconnect }: Props) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sendBtnRef = useRef<HTMLButtonElement>(null);
  const isStreaming = messages.some((m) => m.streaming);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    bottomRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [messages]);

  const autoResize = () => {
    const ta = textareaRef.current;
    if (ta) { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 100)}px`; }
  };

  const submit = () => {
    if (!input.trim() || isStreaming) return;
    onSend(input.trim());
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
  };

  const onSendMove = (e: MouseEvent<HTMLButtonElement>) => {
    const btn = sendBtnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    btn.style.setProperty('--gx', `${((e.clientX - r.left) / r.width) * 100}%`);
    btn.style.setProperty('--gy', `${((e.clientY - r.top) / r.height) * 100}%`);
  };

  const statusLabel = status === 'waking' ? 'waking up…' : status;

  return (
    <section className="right-panel" aria-label="Research chat">
      <div className="chat-header">
        <div className="chat-title">
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--accent2)" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          Research Chat
          <span className={`status-pill ${status}`} role="status" aria-live="polite">
            <span aria-hidden="true" className="status-pill-dot" />
            {statusLabel}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {(status === 'error' || status === 'waking') && (
            <button type="button" className="reconnect-btn" onClick={onReconnect}>Reconnect</button>
          )}
          {messages.length > 0 && (
            <button type="button" className="chat-clear-btn" onClick={onClear} aria-label="Clear chat history">Clear</button>
          )}
        </div>
      </div>

      <div
        className="chat-messages"
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-busy={isStreaming}
      >
        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty-icon">✦</div>
            <h3>Ask anything</h3>
            <p>Ask about ingested papers — citations, methods, implementations, or comparisons.</p>
          </div>
        ) : (
          messages.map((msg) => <Message key={msg.id} msg={msg} />)
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-row">
        <textarea
          ref={textareaRef}
          className="chat-textarea"
          rows={1}
          placeholder="Ask about papers, citations, or implementations…"
          value={input}
          onChange={(e) => { setInput(e.target.value); autoResize(); }}
          onKeyDown={onKey}
          disabled={isStreaming}
          aria-label="Ask a question about the ingested papers"
        />
        <button
          type="button"
          ref={sendBtnRef}
          className="chat-send-btn"
          onClick={submit}
          onMouseMove={onSendMove}
          disabled={!input.trim() || isStreaming}
          title="Send (Enter)"
          aria-label="Send message"
        >
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
          </svg>
        </button>
      </div>
    </section>
  );
}

function Message({ msg }: { msg: ChatMessage }) {
  const isEmpty = msg.streaming && msg.content === '';

  return (
    <div className={`msg-wrap ${msg.role}`}>
      <div className={`bubble ${msg.role}`}>
        {isEmpty ? (
          <ThinkingDots />
        ) : (
          <>
            {msg.content}
            {msg.streaming && <span className="chat-cursor" />}
          </>
        )}
      </div>
      {msg.role === 'assistant' && !msg.streaming && msg.sources && msg.sources.length > 0 && (
        <div className="chat-sources" aria-label="Sources used">
          {msg.sources.slice(0, 5).map((s) => (
            <span key={s} className="source-tag">{s.replace('arxiv:', '').replace('github:', '')}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="thinking-dots" role="status" aria-label="Generating response">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{
            width: 6, height: 6, borderRadius: '50%',
            background: 'var(--accent2)',
            animation: `thinking 1.2s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
      <style>{`@keyframes thinking { 0%,60%,100%{transform:translateY(0);opacity:.4} 30%{transform:translateY(-4px);opacity:1} }`}</style>
    </span>
  );
}
