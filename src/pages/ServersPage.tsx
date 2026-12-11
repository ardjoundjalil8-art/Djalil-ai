import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, Cpu, HardDrive, Plus, RefreshCw, Server, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { t } from '../lib/i18n.ts';
import {
  createExternalNode,
  deleteOwnedDoc,
  updateExternalNode,
} from '../services/firestoreService.ts';
import type { ExternalNode, SystemMetrics } from '../types/index.ts';

function formatBytes(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}h ${m}m ${s}s`;
}

export function ServersPage() {
  const { user, lang, externalNodes, refreshAllData, setGlobalError } = usePlatform();

  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [nodeName, setNodeName] = useState('');
  const [nodeUrl, setNodeUrl] = useState('');
  const [nodeKind, setNodeKind] = useState<'api' | 'webhook' | 'compute'>('api');
  const [pingingId, setPingingId] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const res = await authFetch('/api/system/metrics');
      if (res.ok) {
        setMetrics((await res.json()) as SystemMetrics);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load server metrics.');
    } finally {
      setLoadingMetrics(false);
    }
  }, [setGlobalError]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !nodeName.trim() || !nodeUrl.trim()) return;
    try {
      await createExternalNode(user.uid, {
        name: nodeName,
        url: nodeUrl,
        kind: nodeKind,
        lastStatus: 'unchecked',
        lastLatencyMs: 0,
      });
      setShowAdd(false);
      setNodeName('');
      setNodeUrl('');
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to register node.');
    }
  };

  const handlePingNode = async (node: ExternalNode) => {
    setPingingId(node.id);
    try {
      const res = await authFetch('/api/system/ping-node', {
        method: 'POST',
        body: JSON.stringify({ url: node.url }),
      });
      const data = await res.json();
      if (!res.ok) {
        await updateExternalNode(node.id, {
          lastStatus: `error: ${String(data.error || 'failed').slice(0, 30)}`,
          lastLatencyMs: 0,
        });
      } else {
        await updateExternalNode(node.id, {
          lastStatus: `HTTP ${data.statusCode}`,
          lastLatencyMs: data.latencyMs ?? 0,
        });
      }
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Ping failed.');
    } finally {
      setPingingId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'serversTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'serversSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loadingMetrics}
            onClick={() => void loadMetrics()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E1422] border border-white/[0.1] text-white text-xs font-semibold rounded-lg"
          >
            <RefreshCw className={`w-4 h-4 text-blue-400 ${loadingMetrics ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'refresh')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addNode')}</span>
          </button>
        </div>
      </div>

      {/* Real Host Telemetry */}
      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t(lang, 'cpuLabel')}</span>
              <Cpu className="w-4 h-4 text-blue-400" />
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-white">
              {metrics.cpuCount} Cores
            </div>
            <p className="text-xs text-slate-400 truncate">
              Load: {metrics.loadAvg.map((v) => v.toFixed(2)).join(' / ')}
            </p>
          </div>

          <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t(lang, 'ramLabel')}</span>
              <HardDrive className="w-4 h-4 text-red-400" />
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-white">
              {metrics.memory.usedPercent}%
            </div>
            <p className="text-xs text-slate-400 font-mono-tabular">
              {formatBytes(metrics.memory.usedBytes)} / {formatBytes(metrics.memory.totalBytes)}
            </p>
          </div>

          <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t(lang, 'uptimeLabel')}</span>
              <Activity className="w-4 h-4 text-blue-400" />
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-white">
              {formatDuration(metrics.processUptimeSeconds)}
            </div>
            <p className="text-xs text-slate-400 font-mono-tabular">
              Node {metrics.nodeVersion} · RSS {formatBytes(metrics.memory.processRssBytes)}
            </p>
          </div>

          <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t(lang, 'hostInfo')}</span>
              <Server className="w-4 h-4 text-blue-400" />
            </div>
            <div className="font-mono-tabular text-lg font-bold text-white truncate">
              {metrics.hostname}
            </div>
            <p className="text-xs text-slate-400">
              {metrics.platform} / {metrics.arch} · Gemini:{' '}
              <span className={metrics.services.ollamaApi === 'connected' ? 'text-blue-400' : 'text-red-400'}>
                {metrics.services.ollamaApi === 'connected' ? t(lang, 'connected') : t(lang, 'needsKey')}
              </span>
            </p>
          </div>
        </div>
      )}

      {/* Add External Node */}
      {showAdd && (
        <form
          onSubmit={(e) => void handleAddNode(e)}
          className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={nodeName}
              onChange={(e) => setNodeName(e.target.value)}
              placeholder={t(lang, 'nodeName')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            />
            <input
              type="url"
              required
              value={nodeUrl}
              onChange={(e) => setNodeUrl(e.target.value)}
              placeholder="https://api.example.com"
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white font-mono-tabular"
            />
            <select
              value={nodeKind}
              onChange={(e) => setNodeKind(e.target.value as 'api' | 'webhook' | 'compute')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              <option value="api">API Endpoint</option>
              <option value="webhook">Webhook</option>
              <option value="compute">Compute Server</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg">
              {t(lang, 'save')}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 bg-white/[0.04] text-slate-300 text-xs rounded-lg"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        </form>
      )}

      {/* External Nodes */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-white">{t(lang, 'externalNodes')}</h3>
        {externalNodes.length === 0 ? (
          <p className="text-sm text-slate-400">{t(lang, 'empty')}</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {externalNodes.map((node) => (
              <div key={node.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{node.name}</p>
                  <p className="text-xs text-slate-400 font-mono-tabular truncate">
                    {node.url} · {node.lastStatus} · {node.lastLatencyMs} ms
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={pingingId === node.id}
                    onClick={() => void handlePingNode(node)}
                    className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-xs font-medium rounded-md"
                  >
                    {pingingId === node.id ? t(lang, 'loading') : t(lang, 'pingNow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteOwnedDoc('externalNodes', node.id).then(refreshAllData)}
                    className="p-1.5 text-slate-400 hover:text-red-400"
                    title={t(lang, 'delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </motion.div>
  );
}
