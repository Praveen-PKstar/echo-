import {
  AlertTriangle,
  ArrowRight,
  Database,
  FileText,
  GitBranch,
  Maximize2,
  MessageSquareText,
  Network,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  FactConflict,
  LanguageCode,
  MemoryFact,
  SourceDoc,
  UserRole,
} from '../../shared/types.ts';
import { getCopy } from '../i18n.ts';
import type { PageRoute } from './HomePage.tsx';

interface KnowledgeGraphPageProps {
  language: LanguageCode;
  role: UserRole;
  sources: SourceDoc[];
  facts: MemoryFact[];
  conflicts: FactConflict[];
  loadingSample: boolean;
  onLoadSample: () => void;
  onNavigate: (page: PageRoute) => void;
}

type NodeKind = 'source' | 'topic' | 'fact';
type GraphScope = 'all' | 'active' | 'conflicts';

interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  status?: MemoryFact['status'];
  source?: SourceDoc;
  fact?: MemoryFact;
  topicName?: string;
}

interface GraphEdge {
  id: string;
  from: string;
  to: string;
  kind: 'source_topic' | 'topic_fact' | 'conflict';
}

function truncateLabel(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function KnowledgeGraphPage({
  language,
  role,
  sources,
  facts,
  conflicts,
  loadingSample,
  onLoadSample,
  onNavigate,
}: KnowledgeGraphPageProps) {
  const t = getCopy(language).graph;
  const homeCopy = role === 'manager' ? getCopy(language).managerHome : getCopy(language).home;
  const isManager = role === 'manager';

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<GraphScope>('all');
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { nodes, edges, topicCount, conflictEdgeCount, svgHeight } = useMemo(() => {
    const q = query.trim().toLowerCase();

    const filteredFacts = facts.filter((f) => {
      if (scope === 'active' && f.status !== 'active') return false;
      if (
        scope === 'conflicts' &&
        f.status !== 'pending_conflict' &&
        f.status !== 'superseded' &&
        !conflicts.some((c) => c.oldFactId === f.id || c.newFactId === f.id)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.subject.toLowerCase().includes(q) ||
        f.value.toLowerCase().includes(q) ||
        f.sourceName.toLowerCase().includes(q)
      );
    });

    const factSourceIds = new Set(filteredFacts.map((f) => f.sourceId));
    const filteredSources = sources.filter((s) => {
      if (scope === 'conflicts') {
        return (
          factSourceIds.has(s.id) ||
          conflicts.some((c) => c.oldSourceId === s.id || c.newSourceId === s.id)
        );
      }
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || factSourceIds.has(s.id);
    });

    const topicMap = new Map<string, MemoryFact[]>();
    for (const f of filteredFacts) {
      const key = (f.subject || 'General').trim();
      const list = topicMap.get(key) ?? [];
      list.push(f);
      topicMap.set(key, list);
    }
    const topics = Array.from(topicMap.entries());

    const rowHeight = 76;
    const topPad = 56;
    const maxRows = Math.max(filteredSources.length, topics.length, filteredFacts.length, 1);
    const height = Math.max(460, maxRows * rowHeight + topPad + 36);

    const distributeY = (index: number, count: number): number => {
      if (count <= 1) return height / 2;
      const usable = height - topPad - 44;
      const step = usable / (count - 1);
      return topPad + 22 + index * step;
    };

    const builtNodes: GraphNode[] = [];
    const builtEdges: GraphEdge[] = [];
    const nodeIds = new Set<string>();

    filteredSources.forEach((src, i) => {
      const id = `src:${src.id}`;
      nodeIds.add(id);
      builtNodes.push({
        id,
        kind: 'source',
        label: truncateLabel(src.name, 26),
        sublabel: `${src.type.toUpperCase()} · ${src.chunkCount} chunks`,
        x: 34,
        y: distributeY(i, filteredSources.length),
        source: src,
      });
    });

    topics.forEach(([topicName, topicFacts], i) => {
      const id = `topic:${topicName}`;
      nodeIds.add(id);
      builtNodes.push({
        id,
        kind: 'topic',
        label: truncateLabel(topicName, 24),
        sublabel: `${topicFacts.length} ${topicFacts.length === 1 ? 'fact' : 'facts'}`,
        x: 350,
        y: distributeY(i, topics.length),
        topicName,
      });

      const linkedSourceIds = new Set(topicFacts.map((f) => f.sourceId));
      for (const srcId of linkedSourceIds) {
        const sKey = `src:${srcId}`;
        if (nodeIds.has(sKey)) {
          builtEdges.push({
            id: `e:${sKey}->${id}`,
            from: sKey,
            to: id,
            kind: 'source_topic',
          });
        }
      }
    });

    filteredFacts.forEach((fact, i) => {
      const id = `fact:${fact.id}`;
      nodeIds.add(id);
      builtNodes.push({
        id,
        kind: 'fact',
        label: truncateLabel(fact.label, 27),
        sublabel: truncateLabel(fact.value, 30),
        x: 666,
        y: distributeY(i, filteredFacts.length),
        status: fact.status,
        fact,
      });

      const topicKey = `topic:${(fact.subject || 'General').trim()}`;
      if (nodeIds.has(topicKey)) {
        builtEdges.push({
          id: `e:${topicKey}->${id}`,
          from: topicKey,
          to: id,
          kind: 'topic_fact',
        });
      }
    });

    let cEdges = 0;
    for (const c of conflicts) {
      const oldId = `fact:${c.oldFactId}`;
      const newId = `fact:${c.newFactId}`;
      if (nodeIds.has(oldId) && nodeIds.has(newId)) {
        builtEdges.push({
          id: `conflict:${c.id}`,
          from: oldId,
          to: newId,
          kind: 'conflict',
        });
        cEdges += 1;
      }
    }

    return {
      nodes: builtNodes,
      edges: builtEdges,
      topicCount: topics.length,
      conflictEdgeCount: cEdges,
      svgHeight: height,
    };
  }, [sources, facts, conflicts, query, scope]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const activeFocusId = hoveredId ?? selectedId;
  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeFocusId) return set;
    set.add(activeFocusId);
    for (const edge of edges) {
      if (edge.from === activeFocusId) set.add(edge.to);
      if (edge.to === activeFocusId) set.add(edge.from);
    }
    return set;
  }, [activeFocusId, edges]);

  const selectedNode = useMemo(() => {
    if (selectedId && nodeMap.has(selectedId)) return nodeMap.get(selectedId)!;
    return nodes[0] ?? null;
  }, [selectedId, nodeMap, nodes]);

  const selectedNeighbors = useMemo(() => {
    if (!selectedNode) return [];
    const list: GraphNode[] = [];
    const seen = new Set<string>();
    for (const edge of edges) {
      const otherId =
        edge.from === selectedNode.id ? edge.to : edge.to === selectedNode.id ? edge.from : null;
      if (otherId && !seen.has(otherId)) {
        const node = nodeMap.get(otherId);
        if (node) {
          seen.add(otherId);
          list.push(node);
        }
      }
    }
    return list;
  }, [selectedNode, edges, nodeMap]);

  const nodeWidth = 228;
  const nodeHeight = 52;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isManager ? t.managerTitle : t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {isManager ? t.managerSubtitle : t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('ask')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <MessageSquareText className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {t.openInAsk}
          </button>

          {conflicts.some((c) => c.status === 'pending') && (
            <button
              type="button"
              onClick={() => onNavigate('changes')}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-sm font-medium text-white whitespace-nowrap"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              {t.reviewConflicts}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Sources</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {sources.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Topics</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {topicCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Extracted Facts</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {facts.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Conflict Links</div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {conflictEdgeCount}
          </div>
        </div>
      </div>

      {sources.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center space-y-4">
          <Network className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">{t.empty}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={loadingSample}
              onClick={onLoadSample}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              {loadingSample ? homeCopy.loadingSample : homeCopy.loadSample}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add')}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {t.addKnowledge}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filter & Zoom Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
                  className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                  className="min-h-[40px] w-full sm:w-64 pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div
                role="tablist"
                aria-label="Graph scope filter"
                className="inline-flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
              >
                {(
                  [
                    { id: 'all', label: t.filterAll },
                    { id: 'active', label: t.filterActive },
                    { id: 'conflicts', label: t.filterConflicts },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={scope === item.id}
                    onClick={() => setScope(item.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      scope === item.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="inline-flex items-center gap-1 self-start md:self-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                aria-label={t.zoomOut}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
                aria-label={t.zoomIn}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setSelectedId(null);
                  setQuery('');
                  setScope('all');
                }}
                aria-label={t.resetView}
                className="min-h-[34px] px-2.5 flex items-center gap-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t.resetView}
              </button>
            </div>
          </div>

          {/* Graph Canvas + Node Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="overflow-auto max-h-[620px] bg-slate-50/50 dark:bg-slate-950/60">
                {nodes.length === 0 ? (
                  <div className="py-16 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No matching nodes in the current filter.
                  </div>
                ) : (
                  <svg
                    viewBox={`0 0 930 ${svgHeight}`}
                    style={{
                      width: `${Math.round(930 * zoom)}px`,
                      minWidth: '100%',
                      height: `${Math.round(svgHeight * zoom)}px`,
                    }}
                    role="img"
                    aria-label="Interactive workspace knowledge graph"
                    className="select-none"
                  >
                    {/* Tier headers */}
                    <text
                      x="34"
                      y="28"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
                    >
                      01. Source Documents
                    </text>
                    <text
                      x="350"
                      y="28"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
                    >
                      02. Subject Entities
                    </text>
                    <text
                      x="666"
                      y="28"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
                    >
                      03. Extracted Facts &amp; States
                    </text>

                    {/* Subtle column divider hairlines */}
                    <line
                      x1="306"
                      y1="18"
                      x2="306"
                      y2={svgHeight - 16}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray="3 4"
                    />
                    <line
                      x1="622"
                      y1="18"
                      x2="622"
                      y2={svgHeight - 16}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray="3 4"
                    />

                    {/* Edges */}
                    {edges.map((edge) => {
                      const from = nodeMap.get(edge.from);
                      const to = nodeMap.get(edge.to);
                      if (!from || !to) return null;

                      const isHighlighted =
                        !activeFocusId ||
                        edge.from === activeFocusId ||
                        edge.to === activeFocusId;

                      if (edge.kind === 'conflict') {
                        const x1 = from.x + nodeWidth;
                        const y1 = from.y;
                        const x2 = to.x + nodeWidth;
                        const y2 = to.y;
                        const ctrlX = x1 + 36;
                        return (
                          <path
                            key={edge.id}
                            d={`M ${x1} ${y1} C ${ctrlX} ${y1}, ${ctrlX} ${y2}, ${x2} ${y2}`}
                            fill="none"
                            stroke="#d97706"
                            strokeWidth={isHighlighted ? 2.2 : 1.3}
                            strokeDasharray="5 4"
                            opacity={isHighlighted ? 0.95 : 0.2}
                          />
                        );
                      }

                      const x1 = from.x + nodeWidth;
                      const y1 = from.y;
                      const x2 = to.x;
                      const y2 = to.y;
                      const midX = (x1 + x2) / 2;

                      return (
                        <path
                          key={edge.id}
                          d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                          fill="none"
                          stroke={isHighlighted ? '#2563eb' : '#94a3b8'}
                          strokeWidth={isHighlighted && activeFocusId ? 2 : 1.25}
                          opacity={activeFocusId ? (isHighlighted ? 0.9 : 0.16) : 0.45}
                        />
                      );
                    })}

                    {/* Nodes */}
                    {nodes.map((node) => {
                      const isSelected = selectedNode?.id === node.id;
                      const isDimmed = activeFocusId && !connectedNodeIds.has(node.id);

                      let strokeClass = 'stroke-slate-300 dark:stroke-slate-700';
                      let fillClass = 'fill-white dark:fill-slate-900';
                      let badgeColor = '#2563eb';

                      if (node.kind === 'topic') {
                        badgeColor = '#0f172a';
                        fillClass = 'fill-slate-50 dark:fill-slate-800/90';
                      } else if (node.kind === 'fact') {
                        if (node.status === 'pending_conflict') {
                          badgeColor = '#d97706';
                          strokeClass = 'stroke-amber-400 dark:stroke-amber-700';
                        } else if (node.status === 'superseded' || node.status === 'rejected') {
                          badgeColor = '#64748b';
                          fillClass = 'fill-slate-50 dark:fill-slate-900/60';
                        } else {
                          badgeColor = '#16a34a';
                        }
                      }

                      if (isSelected) {
                        strokeClass = 'stroke-blue-600 dark:stroke-blue-400';
                      }

                      return (
                        <g
                          key={node.id}
                          transform={`translate(${node.x}, ${node.y - nodeHeight / 2})`}
                          onClick={() => setSelectedId(node.id)}
                          onMouseEnter={() => setHoveredId(node.id)}
                          onMouseLeave={() => setHoveredId(null)}
                          opacity={isDimmed ? 0.28 : 1}
                          className="cursor-pointer transition-opacity duration-150"
                        >
                          <rect
                            width={nodeWidth}
                            height={nodeHeight}
                            rx={8}
                            className={`${fillClass} ${strokeClass}`}
                            strokeWidth={isSelected ? 2 : 1}
                          />
                          <rect x={10} y={13} width={6} height={26} rx={2} fill={badgeColor} />
                          <text
                            x={24}
                            y={22}
                            className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
                          >
                            {node.label}
                          </text>
                          <text
                            x={24}
                            y={39}
                            className="fill-slate-500 dark:fill-slate-400 text-[10.5px]"
                          >
                            {node.sublabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>

              {/* Graph Legend Footer */}
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" aria-hidden="true" />
                    Source Document
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-slate-900 dark:bg-slate-300" aria-hidden="true" />
                    Topic Entity
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                    Active Fact
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
                    Conflict Link
                  </span>
                </div>
                <span className="tabular-nums">
                  {nodes.length} nodes · {edges.length} links
                </span>
              </div>
            </div>

            {/* Right Column: Node Inspector */}
            <aside
              aria-label={t.inspectorTitle}
              className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.inspectorTitle}
                </h2>
                {selectedNode && (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                    {selectedNode.kind}
                  </span>
                )}
              </div>

              {!selectedNode ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.selectNodeHint}</p>
              ) : (
                <div className="space-y-4">
                  {selectedNode.kind === 'source' && selectedNode.source && (
                    <>
                      <div>
                        <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedNode.source.type.toUpperCase()}</span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 break-words">
                          {selectedNode.source.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {selectedNode.source.chunkCount} chunks · {selectedNode.source.factCount}{' '}
                          facts · {selectedNode.source.piiMasked.total} PII masked
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {selectedNode.source.previewText}
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigate('library')}
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Open in Document Library
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}

                  {selectedNode.kind === 'topic' && (
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                        <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Topic Entity</span>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                        {selectedNode.topicName}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {selectedNeighbors.length} connected nodes
                      </p>
                    </div>
                  )}

                  {selectedNode.kind === 'fact' && selectedNode.fact && (
                    <>
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {selectedNode.fact.subject} · {selectedNode.fact.category.replace('_', ' ')}
                          </span>
                          <span
                            className={`font-semibold ${
                              selectedNode.fact.status === 'pending_conflict'
                                ? 'text-amber-700 dark:text-amber-400'
                                : selectedNode.fact.status === 'active'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {selectedNode.fact.status.replace('_', ' ')}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {selectedNode.fact.label}
                        </h3>
                        <div className="mt-1 text-sm font-semibold text-blue-700 dark:text-blue-400">
                          {selectedNode.fact.value}
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {selectedNode.fact.sourceName} · {selectedNode.fact.pageOrDate}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 italic leading-relaxed">
                          “{selectedNode.fact.quote}”
                        </p>
                      </div>

                      {selectedNode.fact.status === 'pending_conflict' && (
                        <button
                          type="button"
                          onClick={() => onNavigate('changes')}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-medium text-white"
                        >
                          {t.reviewConflicts}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </>
                  )}

                  {/* Connected Neighbors */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.connectionsLabel} ({selectedNeighbors.length})
                    </div>
                    {selectedNeighbors.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">No linked nodes.</p>
                    ) : (
                      <ul className="space-y-1.5 max-h-60 overflow-y-auto">
                        {selectedNeighbors.map((neighbor) => (
                          <li key={neighbor.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedId(neighbor.id)}
                              className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-left transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {neighbor.kind === 'source'
                                    ? neighbor.source?.name
                                    : neighbor.kind === 'topic'
                                      ? neighbor.topicName
                                      : neighbor.fact?.label}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {neighbor.kind === 'fact'
                                    ? neighbor.fact?.value
                                    : neighbor.sublabel}
                                </div>
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
