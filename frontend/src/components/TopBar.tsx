import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';

interface Props {
  onIngest: (arxivId: string) => void;
  loading: boolean;
  papersLoaded: number;
  view: 'graph' | 'leaderboard';
  onViewChange: (v: 'graph' | 'leaderboard') => void;
}

function parseArxivId(raw: string): string | null {
  const value = raw.trim();
  const urlMatch = value.match(/(?:(?:https?:)?\/\/)?(?:www\.)?(?:arxiv\.org|alphaxiv\.org)\/(?:abs|pdf)\/([^?#]+)/i);
  const id = (urlMatch?.[1] ?? value.replace(/^arxiv:/i, ''))
    .replace(/\.pdf$/i, '')
    .replace(/v\d+$/i, '')
    .trim();
  return /^(?:\d{4}\.\d{4,5}|[a-z][a-z0-9.-]*\/\d{7})$/i.test(id) ? id : null;
}

export function TopBar({ onIngest, loading, papersLoaded, view, onViewChange }: Props) {
  const [input, setInput] = useState('');
  const [inputError, setInputError] = useState('');
  const btnRef = useRef<HTMLButtonElement>(null);

  const submit = () => {
    const id = parseArxivId(input);
    if (!id) {
      setInputError('Enter a valid arXiv ID or arXiv paper URL.');
      return;
    }
    setInputError('');
    onIngest(id);
    setInput('');
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit();
  };

  const onBtnMove = (e: MouseEvent<HTMLButtonElement>) => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    btn.style.setProperty('--gx', `${((e.clientX - r.left) / r.width) * 100}%`);
    btn.style.setProperty('--gy', `${((e.clientY - r.top) / r.height) * 100}%`);
  };

  return (
    <header className="nav" aria-label="PaperLineage navigation">
      <a href="/" className="nav-logo" aria-label="PaperLineage home">
        Paper<span>Lineage</span>
      </a>

      <div className="nav-search">
        <svg aria-hidden="true" className="nav-search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
        </svg>
        <input
          className="nav-input"
          type="text"
          placeholder="arXiv ID or URL (arxiv.org, alphaxiv.org)…"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (inputError) setInputError('');
          }}
          onKeyDown={onKey}
          disabled={loading}
          aria-label="arXiv ID or paper URL"
          aria-invalid={Boolean(inputError)}
          aria-describedby={inputError ? 'arxiv-input-error' : undefined}
        />
        {inputError && <span id="arxiv-input-error" className="nav-input-error" role="alert">{inputError}</span>}
      </div>

      <button
        ref={btnRef}
        className="nav-trace-btn"
        onClick={submit}
        onMouseMove={onBtnMove}
        disabled={loading || !input.trim()}
        aria-label={loading ? 'Ingesting paper' : 'Trace paper'}
      >
        {loading ? (
          <>
            <Spinner />
            Ingesting…
          </>
        ) : (
          <>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
            Trace
          </>
        )}
      </button>

      <div className="nav-tabs" role="tablist" aria-label="Primary view">
        <button
          className={`nav-tab${view === 'graph' ? ' active' : ''}`}
          onClick={() => onViewChange('graph')}
          role="tab"
          aria-selected={view === 'graph'}
        >
          Graph
        </button>
        <button
          className={`nav-tab${view === 'leaderboard' ? ' active' : ''}`}
          onClick={() => onViewChange('leaderboard')}
          role="tab"
          aria-selected={view === 'leaderboard'}
        >
          Rankings
        </button>
      </div>

      <div className="nav-status" role="status" aria-live="polite">
        <span aria-hidden="true" className={`nav-dot${papersLoaded === 0 && !loading ? ' inactive' : loading ? ' loading' : ''}`} />
        <span className="nav-papers">
          {loading ? 'ingesting…' : papersLoaded > 0 ? `${papersLoaded} paper${papersLoaded > 1 ? 's' : ''}` : 'ready'}
        </span>
      </div>
    </header>
  );
}

function Spinner() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      style={{ animation: 'spin 0.7s linear infinite' }}>
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
