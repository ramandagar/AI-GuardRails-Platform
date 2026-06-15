import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Network, AlertTriangle, Loader2, Shield, Users, GitBranch, RefreshCw, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import clsx from 'clsx';
import trustGraphService from '../services/trustGraphService';

// Force-directed graph using vanilla JS + Canvas (no d3 dependency needed)
function ForceGraph({ nodes, edges, selectedNode, onNodeSelect, width, height }) {
  const canvasRef = useRef(null);
  const simulationRef = useRef(null);
  const nodesRef = useRef([]);
  const edgesRef = useRef([]);
  const animFrameRef = useRef(null);
  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const draggingRef = useRef(null);
  const panStartRef = useRef(null);

  const getTrustColor = (score) => {
    if (score >= 0.7) return '#10b981'; // emerald-500
    if (score >= 0.4) return '#f59e0b'; // amber-500
    return '#ef4444'; // red-500
  };

  const getTrustBg = (score) => {
    if (score >= 0.7) return '#d1fae5';
    if (score >= 0.4) return '#fef3c7';
    return '#fee2e2';
  };

  useEffect(() => {
    if (!nodes.length) return;

    // Initialize positions
    const simNodes = nodes.map((n, i) => ({
      ...n,
      x: width / 2 + (Math.random() - 0.5) * width * 0.6,
      y: height / 2 + (Math.random() - 0.5) * height * 0.6,
      vx: 0,
      vy: 0,
      radius: 20 + (n.trust_score || 0.5) * 15,
    }));

    const simEdges = edges.map(e => ({
      ...e,
      sourceNode: simNodes.find(n => n.id === e.source),
      targetNode: simNodes.find(n => n.id === e.target),
    })).filter(e => e.sourceNode && e.targetNode);

    nodesRef.current = simNodes;
    edgesRef.current = simEdges;

    // Simple force simulation
    const alpha = 0.3;
    const centerX = width / 2;
    const centerY = height / 2;

    const simulate = () => {
      const ns = nodesRef.current;
      const es = edgesRef.current;

      for (let iter = 0; iter < 3; iter++) {
        // Center gravity
        ns.forEach(n => {
          n.vx += (centerX - n.x) * 0.001;
          n.vy += (centerY - n.y) * 0.001;
        });

        // Repulsion between nodes
        for (let i = 0; i < ns.length; i++) {
          for (let j = i + 1; j < ns.length; j++) {
            const dx = ns[j].x - ns[i].x;
            const dy = ns[j].y - ns[i].y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const force = 2000 / (dist * dist);
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            ns[i].vx -= fx;
            ns[i].vy -= fy;
            ns[j].vx += fx;
            ns[j].vy += fy;
          }
        }

        // Attraction along edges
        es.forEach(e => {
          if (!e.sourceNode || !e.targetNode) return;
          const dx = e.targetNode.x - e.sourceNode.x;
          const dy = e.targetNode.y - e.sourceNode.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = (dist - 120) * 0.005;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          e.sourceNode.vx += fx;
          e.sourceNode.vy += fy;
          e.targetNode.vx -= fx;
          e.targetNode.vy -= fy;
        });

        // Update positions with damping
        ns.forEach(n => {
          if (n === draggingRef.current) return;
          n.vx *= 0.85;
          n.vy *= 0.85;
          n.x += n.vx;
          n.y += n.vy;
          // Bounds
          n.x = Math.max(40, Math.min(width - 40, n.x));
          n.y = Math.max(40, Math.min(height - 40, n.y));
        });
      }
    };

    // Run simulation iterations to settle
    for (let i = 0; i < 100; i++) simulate();

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);

      const { x: tx, y: ty, scale: s } = transformRef.current;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(s, s);

      // Draw edges
      edgesRef.current.forEach(e => {
        if (!e.sourceNode || !e.targetNode) return;
        const edgeWidth = Math.max(1, Math.min(6, (e.call_count || 1) / 20));
        const trust = e.trust_score ?? 0.5;

        ctx.beginPath();
        ctx.moveTo(e.sourceNode.x, e.sourceNode.y);
        ctx.lineTo(e.targetNode.x, e.targetNode.y);
        ctx.strokeStyle = getTrustColor(trust) + '60';
        ctx.lineWidth = edgeWidth;
        ctx.stroke();

        // Call count label
        const mx = (e.sourceNode.x + e.targetNode.x) / 2;
        const my = (e.sourceNode.y + e.targetNode.y) / 2;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${e.call_count || 0} calls`, mx, my - 6);
      });

      // Draw nodes
      nodesRef.current.forEach(n => {
        const r = n.radius;
        const trust = n.trust_score ?? 0.5;
        const isSelected = selectedNode?.id === n.id;

        // Shadow
        ctx.shadowColor = 'rgba(0,0,0,0.1)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;

        // Circle background
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = getTrustBg(trust);
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // Circle border
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? '#6366f1' : getTrustColor(trust);
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.stroke();

        // Selection ring
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 4, 0, Math.PI * 2);
          ctx.strokeStyle = '#6366f140';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Name label
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const name = n.name || 'Agent';
        const displayName = name.length > 10 ? name.slice(0, 10) + '…' : name;
        ctx.fillText(displayName, n.x, n.y - 2);

        // Score label
        ctx.fillStyle = '#64748b';
        ctx.font = '9px sans-serif';
        ctx.fillText(`${(trust * 100).toFixed(0)}%`, n.x, n.y + 10);
      });

      ctx.restore();
      animFrameRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [nodes, edges, width, height, selectedNode]);

  // Mouse interaction
  const getNodeAt = useCallback((clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { x: tx, y: ty, scale: s } = transformRef.current;
    const mx = (clientX - rect.left - tx) / s;
    const my = (clientY - rect.top - ty) / s;

    for (const n of nodesRef.current) {
      const dx = mx - n.x;
      const dy = my - n.y;
      if (dx * dx + dy * dy < n.radius * n.radius) return n;
    }
    return null;
  }, []);

  const handleMouseDown = useCallback((e) => {
    const node = getNodeAt(e.clientX, e.clientY);
    if (node) {
      draggingRef.current = node;
    } else {
      panStartRef.current = { x: e.clientX - transformRef.current.x, y: e.clientY - transformRef.current.y };
    }
  }, [getNodeAt]);

  const handleMouseMove = useCallback((e) => {
    if (draggingRef.current) {
      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const { x: tx, y: ty, scale: s } = transformRef.current;
      draggingRef.current.x = (e.clientX - rect.left - tx) / s;
      draggingRef.current.y = (e.clientY - rect.top - ty) / s;
      draggingRef.current.vx = 0;
      draggingRef.current.vy = 0;
    } else if (panStartRef.current) {
      transformRef.current.x = e.clientX - panStartRef.current.x;
      transformRef.current.y = e.clientY - panStartRef.current.y;
    }
  }, []);

  const handleMouseUp = useCallback((e) => {
    if (draggingRef.current) {
      const moved = Math.abs(e.movementX) + Math.abs(e.movementY);
      if (moved < 3) {
        onNodeSelect(draggingRef.current);
      }
      draggingRef.current = null;
    }
    panStartRef.current = null;
  }, [onNodeSelect]);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    transformRef.current.scale = Math.max(0.3, Math.min(3, transformRef.current.scale * delta));
  }, []);

  const handleZoomIn = useCallback(() => {
    transformRef.current.scale = Math.min(3, transformRef.current.scale * 1.2);
  }, []);

  const handleZoomOut = useCallback(() => {
    transformRef.current.scale = Math.max(0.3, transformRef.current.scale * 0.8);
  }, []);

  const handleReset = useCallback(() => {
    transformRef.current = { x: 0, y: 0, scale: 1 };
  }, []);

  return (
    <div className="relative">
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1">
        <button onClick={handleZoomIn} className="p-1.5 bg-white rounded-lg border border-slate-200 shadow-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors" title="Zoom in">
          <ZoomIn className="w-4 h-4" />
        </button>
        <button onClick={handleZoomOut} className="p-1.5 bg-white rounded-lg border border-slate-200 shadow-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors" title="Zoom out">
          <ZoomOut className="w-4 h-4" />
        </button>
        <button onClick={handleReset} className="p-1.5 bg-white rounded-lg border border-slate-200 shadow-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors" title="Reset view">
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width, height, cursor: 'grab' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => { draggingRef.current = null; panStartRef.current = null; }}
        onWheel={handleWheel}
      />
    </div>
  );
}

function ViolationsPanel({ violations }) {
  if (!violations || violations.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-500" />
            Trust Violations
          </h3>
        </div>
        <div className="p-6 text-center">
          <Shield className="w-8 h-8 text-emerald-300 mx-auto mb-2" />
          <p className="text-sm text-slate-500">No violations detected</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
        <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-500" />
          Trust Violations ({violations.length})
        </h3>
      </div>
      <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
        {violations.map((v, idx) => (
          <div key={idx} className="px-4 py-3">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full bg-red-50 text-red-700">
                {v.type || v.severity || 'violation'}
              </span>
              <span className="text-[10px] text-slate-400">
                {v.timestamp ? new Date(v.timestamp).toLocaleString() : ''}
              </span>
            </div>
            <p className="text-sm text-slate-600">{v.message || v.description || 'Trust threshold violation'}</p>
            {v.agent_id && (
              <p className="text-[10px] text-slate-400 mt-1">Agent: {v.agent_id}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function NodeDetailPanel({ node, onClose }) {
  if (!node) return null;
  const trust = node.trust_score ?? 0.5;
  const trustColor = trust >= 0.7 ? 'text-emerald-600' : trust >= 0.4 ? 'text-amber-600' : 'text-red-600';
  const trustBg = trust >= 0.7 ? 'bg-emerald-50' : trust >= 0.4 ? 'bg-amber-50' : 'bg-red-50';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">{node.name || 'Agent'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-sm">&times;</button>
        </div>
      </div>
      <div className="p-4 space-y-3">
        <div className={clsx('px-3 py-2 rounded-lg', trustBg)}>
          <p className="text-[10px] uppercase font-semibold text-slate-400">Trust Score</p>
          <p className={clsx('text-2xl font-bold', trustColor)}>{(trust * 100).toFixed(0)}%</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="px-3 py-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] uppercase font-semibold text-slate-400">Status</p>
            <p className="text-sm font-medium text-slate-700">{node.status || 'active'}</p>
          </div>
          <div className="px-3 py-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] uppercase font-semibold text-slate-400">ID</p>
            <p className="text-xs font-mono text-slate-600 truncate">{node.id}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: trust >= 0.7 ? '#10b981' : trust >= 0.4 ? '#f59e0b' : '#ef4444' }} />
          <span className="text-xs text-slate-500">
            {trust >= 0.7 ? 'High trust' : trust >= 0.4 ? 'Medium trust' : 'Low trust — review recommended'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function TrustGraphPage() {
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [stats, setStats] = useState({ total_agents: 0, total_edges: 0, violations: 0, avg_trust: 0 });
  const [violations, setViolations] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [graphDimensions, setGraphDimensions] = useState({ width: 700, height: 500 });
  const containerRef = useRef(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [graphData, statsData, violationsData] = await Promise.all([
        trustGraphService.getGraph(),
        trustGraphService.getStats(),
        trustGraphService.getViolations(),
      ]);
      setGraph(graphData || { nodes: [], edges: [] });
      setStats(statsData || { total_agents: 0, total_edges: 0, violations: 0, avg_trust: 0 });
      setViolations(Array.isArray(violationsData) ? violationsData : []);
    } catch (e) {
      setError('Failed to load trust graph data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setGraphDimensions({
          width: Math.max(400, rect.width),
          height: Math.max(400, Math.min(600, rect.height)),
        });
      }
    };
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  const avgTrust = parseFloat(stats.avg_trust) || 0;
  const trustColor = avgTrust >= 0.7 ? 'text-emerald-600' : avgTrust >= 0.4 ? 'text-amber-600' : 'text-red-600';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-teal-50 rounded-xl">
            <Network className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Multi-Agent Trust Graph</h1>
            <p className="text-sm text-slate-500">Visualize trust relationships and call patterns between agents</p>
          </div>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-blue-50 rounded-lg"><Users className="w-4 h-4 text-blue-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Agents</p>
            <p className="text-lg font-bold text-slate-900">{stats.total_agents}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-indigo-50 rounded-lg"><GitBranch className="w-4 h-4 text-indigo-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Connections</p>
            <p className="text-lg font-bold text-slate-900">{stats.total_edges}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-emerald-50 rounded-lg"><Shield className="w-4 h-4 text-emerald-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Avg Trust</p>
            <p className={clsx('text-lg font-bold', trustColor)}>{(avgTrust * 100).toFixed(0)}%</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-red-50 rounded-lg"><AlertTriangle className="w-4 h-4 text-red-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Violations</p>
            <p className="text-lg font-bold text-slate-900">{stats.violations}</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Graph */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden" ref={containerRef}>
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">Trust Network Graph</h3>
              <div className="flex items-center gap-4 text-[10px]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> High Trust
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Medium Trust
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Low Trust
                </span>
              </div>
            </div>
            {loading ? (
              <div className="flex items-center justify-center" style={{ height: 500 }}>
                <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
              </div>
            ) : graph.nodes.length === 0 ? (
              <div className="flex items-center justify-center" style={{ height: 500 }}>
                <div className="text-center">
                  <Network className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm text-slate-500 font-medium">No agents in the graph</p>
                  <p className="text-xs text-slate-400 mt-1">Create agents to build the trust network</p>
                </div>
              </div>
            ) : (
              <ForceGraph
                nodes={graph.nodes}
                edges={graph.edges}
                selectedNode={selectedNode}
                onNodeSelect={setSelectedNode}
                width={graphDimensions.width - 2}
                height={500}
              />
            )}
          </div>
        </div>

        {/* Right Panel */}
        <div className="space-y-4">
          {selectedNode && (
            <NodeDetailPanel node={selectedNode} onClose={() => setSelectedNode(null)} />
          )}
          <ViolationsPanel violations={violations} />

          {/* Edge Legend */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Edge Thickness = Call Volume</h3>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="w-16 h-[2px] bg-slate-400 rounded-full" />
                <span className="text-xs text-slate-500">1-10 calls</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-16 h-[3px] bg-slate-400 rounded-full" />
                <span className="text-xs text-slate-500">10-50 calls</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-16 h-[5px] bg-slate-400 rounded-full" />
                <span className="text-xs text-slate-500">50+ calls</span>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 mt-3">
              Node color indicates trust score. Edge color shows the average trust between connected agents.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
