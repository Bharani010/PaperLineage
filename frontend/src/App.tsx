import { useCallback, useEffect, useMemo, useState } from 'react';
import { ingestPaper } from './api';
import { ChatPanel } from './components/ChatPanel';
import { ForceGraph } from './components/ForceGraph';
import { LeaderboardView } from './components/LeaderboardView';
import { PaperSidebar } from './components/PaperSidebar';
import { TopBar } from './components/TopBar';
import { useChat } from './hooks/useChat';
import type { GraphLink, GraphNode, IngestionResult } from './types';

interface Toast { id: string; type: 'error' | 'success'; text: string; }

function buildGraph(papers: IngestionResult[]): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const seen = new Set<string>();
  const seenLinks = new Set<string>();

  const addLink = (source: string, target: string, type: GraphLink['type']) => {
    const key = `${type}:${source}->${target}`;
    if (seenLinks.has(key)) return;
    seenLinks.add(key);
    links.push({ source, target, type });
  };

  papers.forEach((paper, idx) => {
    if (!seen.has(paper.arxivId)) {
      seen.add(paper.arxivId);
      nodes.push({
        id: paper.arxivId,
        type: 'paper',
        label: paper.title,
        year: paper.year,
        authors: paper.authors,
        forwardCitations: paper.forwardCitations,
        backwardCitations: paper.backwardCitations,
        isRoot: idx === 0,
      });
    }

    paper.repos.forEach((repo) => {
      const repoId = repo.fullName;
      if (!seen.has(repoId)) {
        seen.add(repoId);
        nodes.push({
          id: repoId,
          type: 'repo',
          label: repoId.split('/')[1] ?? repoId,
          stars: repo.stars,
          runnabilityScore: repo.runnabilityScore,
          runnabilityLabel: repo.runnabilityLabel,
          hasCi: repo.hasCi,
          hasDocker: repo.hasDocker,
          hasDeps: repo.hasDeps,
          url: repo.url,
        });
      }
      addLink(paper.arxivId, repoId, 'implements');
    });

    // References are papers cited by the ingested paper.
    (paper.backwardCitationPapers ?? []).forEach((citation) => {
      if (!citation.paperId) return;
      const citationId = `s2:${citation.paperId}`;
      if (!seen.has(citationId)) {
        seen.add(citationId);
        nodes.push({
          id: citationId,
          type: 'paper',
          label: citation.title?.trim() || 'Untitled paper',
          year: citation.year ?? undefined,
          authors: citation.authors,
          forwardCitations: citation.citationCount ?? undefined,
          citationCount: citation.citationCount ?? undefined,
          semanticScholarId: citation.paperId,
          url: `https://www.semanticscholar.org/paper/${citation.paperId}`,
        });
      }
      addLink(paper.arxivId, citationId, 'cites');
    });

    // Forward citations are papers that cite the ingested paper.
    (paper.forwardCitationPapers ?? []).forEach((citation) => {
      if (!citation.paperId) return;
      const citationId = `s2:${citation.paperId}`;
      if (!seen.has(citationId)) {
        seen.add(citationId);
        nodes.push({
          id: citationId,
          type: 'paper',
          label: citation.title?.trim() || 'Untitled paper',
          year: citation.year ?? undefined,
          authors: citation.authors,
          forwardCitations: citation.citationCount ?? undefined,
          citationCount: citation.citationCount ?? undefined,
          semanticScholarId: citation.paperId,
          url: `https://www.semanticscholar.org/paper/${citation.paperId}`,
        });
      }
      addLink(citationId, paper.arxivId, 'cites');
    });
  });

  return { nodes, links };
}

export default function App() {
  const [papers, setPapers] = useState<IngestionResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<'graph' | 'leaderboard'>('graph');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const { messages, status, sendMessage, clearMessages, reconnect } = useChat();

  const addToast = useCallback((type: Toast['type'], text: string) => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, type, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const handleIngest = useCallback(async (arxivId: string) => {
    setLoading(true);
    try {
      const result = await ingestPaper(arxivId);
      setPapers((prev) => {
        if (prev.find((p) => p.arxivId === result.arxivId)) return prev;
        return [result, ...prev];
      });
      setSelectedId(result.arxivId);
      // Update URL so the page is shareable
      const url = new URL(location.href);
      url.searchParams.set('p', result.arxivId);
      history.pushState({}, '', url.toString());
      addToast('success', `"${result.title.slice(0, 50)}…" ingested`);
    } catch (e) {
      addToast('error', e instanceof Error ? e.message : 'Ingestion failed');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  // Auto-ingest from ?p= query param on first load
  useEffect(() => {
    const p = new URLSearchParams(location.search).get('p');
    if (p) handleIngest(p);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleShare = useCallback(async (arxivId: string) => {
    const url = new URL(location.href);
    url.searchParams.set('p', arxivId);
    try {
      await navigator.clipboard.writeText(url.toString());
      addToast('success', 'Link copied to clipboard');
    } catch {
      addToast('error', 'Clipboard access is unavailable in this browser context');
    }
  }, [addToast]);

  const handleSelectFromLeaderboard = useCallback((arxivId: string) => {
    setSelectedId(arxivId);
    setView('graph');
  }, []);

  const { nodes, links } = useMemo(() => buildGraph(papers), [papers]);
  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  const handleNodeClick = useCallback((node: GraphNode) => {
    setSelectedId((prev) => (prev === node.id ? null : node.id));
  }, []);

  return (
    <div className="app">
      <TopBar
        onIngest={handleIngest}
        loading={loading}
        papersLoaded={papers.length}
        view={view}
        onViewChange={setView}
      />

      <div className="layout">
        <PaperSidebar selected={selectedNode} papers={papers} onShare={handleShare} />

        {view === 'graph' ? (
          <ForceGraph
            nodes={nodes}
            links={links}
            selectedId={selectedId}
            onNodeClick={handleNodeClick}
          />
        ) : (
          <LeaderboardView
            papers={papers}
            onSelectPaper={handleSelectFromLeaderboard}
            onShare={handleShare}
          />
        )}

        <ChatPanel
          messages={messages}
          status={status}
          onSend={sendMessage}
          onClear={clearMessages}
          onReconnect={reconnect}
        />
      </div>

      {toasts.map((t) => (
        <div key={t.id} className="toast-wrap">
          <div className={`toast ${t.type}`}>{t.text}</div>
        </div>
      ))}
    </div>
  );
}
