import React, { useEffect, useRef, useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { api } from '../services/api';
import {
  X,
  Sparkles,
  Send,
  Eye,
  Brain,
  MousePointer,
  CheckCircle2,
  Square,
  ShieldCheck,
  Trash2,
  Copy,
  Download
} from 'lucide-react';

const MAX_AGENT_STEPS = 12;

export default function SidePanel() {
  const {
    isSidePanelOpen,
    setIsSidePanelOpen,
    activeTab,
    observeBrowserState,
    executeAgentAction
  } = useBrowser();

  const [prompt, setPrompt] = useState('');
  const [logs, setLogs] = useState([
    {
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'system',
      message: 'Autonomous Browser Agent ready. Instruct me to browse, search, interact, play media, or scrape data.'
    }
  ]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState('idle'); // idle, observe, reason, act, verify
  const [aiStatus, setAiStatus] = useState('checking');
  const [copiedIdx, setCopiedIdx] = useState(null);

  const abortRef = useRef(null);
  const cancelledRef = useRef(false);
  const pausedGoalRef = useRef(null);
  const taskIdRef = useRef(null);
  const historyRef = useRef([]);
  const logsEndRef = useRef(null);

  useEffect(() => {
    if (!isSidePanelOpen) return undefined;
    let active = true;
    setAiStatus('checking');
    api.getAgentStatus()
      .then(({ configured }) => {
        if (active) setAiStatus(configured ? 'ready' : 'missing');
      })
      .catch(() => {
        if (active) setAiStatus('unavailable');
      });
    return () => {
      active = false;
    };
  }, [isSidePanelOpen]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const isAiReady = aiStatus === 'ready';
  const aiStatusLabel = {
    checking: 'Checking...',
    ready: 'AI Ready',
    missing: 'Configure Vertex AI',
    unavailable: 'Backend unavailable'
  }[aiStatus];

  if (!isSidePanelOpen) return null;

  const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const appendLog = (entry) => {
    setLogs(prev => [...prev, { time: now(), ...entry }]);
  };

  const handleStop = () => {
    cancelledRef.current = true;
    abortRef.current?.abort();
    appendLog({ type: 'error', message: '[Stopped] Autonomous run cancelled by user.' });
    setIsRunning(false);
    setCurrentStep('idle');
  };

  const handleClear = () => {
    if (isRunning) handleStop();
    pausedGoalRef.current = null;
    taskIdRef.current = null;
    historyRef.current = [];
    setLogs([
      {
        time: now(),
        type: 'system',
        message: 'Conversation cleared. Ready for a new autonomous browser instruction.'
      }
    ]);
  };

  const handleCopyScrape = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {}
  };

  const handleDownloadScrape = (scraped) => {
    const ext = scraped.format === 'csv' ? 'csv' : scraped.format === 'markdown' ? 'md' : 'json';
    const mime = scraped.format === 'csv'
      ? 'text/csv;charset=utf-8'
      : scraped.format === 'markdown'
        ? 'text/markdown;charset=utf-8'
        : 'application/json;charset=utf-8';
    const blob = new Blob([scraped.formatted], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scraped-data-${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || isRunning) return;

    const userMsg = prompt.trim();
    setPrompt('');
    appendLog({ type: 'user', message: userMsg });

    const goal = pausedGoalRef.current
      ? `${pausedGoalRef.current}\n\nUser follow-up/confirmation: ${userMsg}`
      : userMsg;
    if (!pausedGoalRef.current) {
      historyRef.current = [];
      taskIdRef.current = typeof crypto?.randomUUID === 'function'
        ? crypto.randomUUID()
        : `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    } else if (!taskIdRef.current) {
      taskIdRef.current = typeof crypto?.randomUUID === 'function'
        ? crypto.randomUUID()
        : `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    const taskId = taskIdRef.current;
    pausedGoalRef.current = null;

    const toHistoryAction = (rawAction, isPassword = false) => {
      if (!rawAction || typeof rawAction !== 'object') return rawAction;
      const { thought: _thought, ...rest } = rawAction;
      if (isPassword && rest.type === 'type') {
        return { ...rest, text: '[REDACTED]' };
      }
      return rest;
    };

    const classifyActionError = (message) => {
      const msg = String(message || 'Action failed.');
      if (/loading timeout|did not become ready|did not finish/i.test(msg)) return `[loading_timeout] ${msg}`;
      if (/stale/i.test(msg)) return `[stale_element] ${msg}`;
      if (/not found/i.test(msg)) return `[missing_element] ${msg}`;
      if (/disabled|read-only/i.test(msg)) return `[disabled_element] ${msg}`;
      if (/inaccessible|closed|failed to load|no web page/i.test(msg)) return `[inaccessible_page] ${msg}`;
      return msg;
    };

    const getActionSignature = (act) => {
      if (!act || typeof act !== 'object') return '';
      return JSON.stringify({
        type: act.type,
        tabId: act.tabId || '',
        windowId: act.windowId || '',
        elementIndex: act.elementIndex ?? '',
        selector: act.selector || '',
        textMatch: act.textMatch || '',
        url: act.url || '',
        operation: act.operation || '',
        decision: act.decision || ''
      });
    };

    let consecutiveFailures = 0;
    let lastFailedSignature = '';

    cancelledRef.current = false;
    setIsRunning(true);

    try {
      for (let step = 1; step <= MAX_AGENT_STEPS; step += 1) {
        if (cancelledRef.current) break;

        setCurrentStep('observe');
        let observation = await observeBrowserState();
        if (observation?.activeTab?.isLoading && !cancelledRef.current) {
          await new Promise(resolve => window.setTimeout(resolve, 450));
          observation = await observeBrowserState();
        }
        const obsUrl = observation?.activeTab?.url || 'about:blank';
        const elemCount = observation?.dom?.interactiveElements?.length ?? 0;
        const tabCount = observation?.tabs?.length ?? 1;
        const winCount = observation?.windows?.length ?? 1;
        const dialogCount = (observation?.dom?.dialogs?.length ?? 0) + (observation?.dom?.jsDialogs?.length ?? 0);

        if (step === 1 || dialogCount > 0 || (observation?.recentPopups?.length ?? 0) > 0) {
          const extras = [];
          if (tabCount > 1) extras.push(`${tabCount} tabs`);
          if (winCount > 1) extras.push(`${winCount} windows`);
          if (dialogCount > 0) extras.push(`${dialogCount} dialog(s)`);
          appendLog({
            type: 'agent',
            message: `[Observe] ${observation?.activeTab?.title || 'New Tab'} (${obsUrl}) • ${elemCount} interactive elements${extras.length ? ` • ${extras.join(', ')}` : ''}`
          });
        }

        if (cancelledRef.current) break;
        setCurrentStep('reason');

        const controller = new AbortController();
        abortRef.current = controller;

        const { action, text: aiText } = await api.askAgent(
          {
            taskId,
            goal,
            step,
            maxSteps: MAX_AGENT_STEPS,
            history: historyRef.current,
            observation
          },
          controller.signal
        );

        if (cancelledRef.current) break;

        if (!action || action.type === 'done') {
          setCurrentStep('verify');
          appendLog({
            type: 'success',
            message: action?.answer || aiText || 'Task complete.'
          });
          historyRef.current = [];
          taskIdRef.current = null;
          break;
        }

        if (action.type === 'ask_user') {
          pausedGoalRef.current = goal;
          appendLog({
            type: 'pause',
            message: `[Paused • ${action.reason || 'confirmation'}] ${action.message}`
          });
          break;
        }

        const actionSig = getActionSignature(action);
        if (actionSig && actionSig === lastFailedSignature) {
          appendLog({
            type: 'error',
            message: `[Stopped] Agent attempted the same failing ${action.type} action consecutively. Re-observing or manual guidance required.`
          });
          break;
        }

        if (action.thought) {
          appendLog({
            type: 'agent',
            message: `[Step ${step} • Reason] ${action.thought}`
          });
        }

        setCurrentStep('act');
        let result;
        try {
          result = await executeAgentAction(action);
        } catch (actionErr) {
          consecutiveFailures += 1;
          lastFailedSignature = actionSig;
          const errMsg = classifyActionError(actionErr?.message || 'Action failed.');
          historyRef.current = [
            ...historyRef.current.slice(-9),
            { step, action: toHistoryAction(action), error: errMsg }
          ];
          appendLog({
            type: 'error',
            message: `[Step ${step} • Retry ${consecutiveFailures}/3] ${errMsg}`
          });
          if (consecutiveFailures >= 3) {
            appendLog({
              type: 'error',
              message: '[Stopped] Reached bounded retry limit (3 consecutive failures). Send a follow-up to continue.'
            });
            break;
          }
          continue;
        }

        consecutiveFailures = 0;
        lastFailedSignature = '';
        setCurrentStep('verify');
        historyRef.current = [
          ...historyRef.current.slice(-9),
          { step, action: toHistoryAction(action, Boolean(result?.isPassword)), result: result.summary }
        ];

        appendLog({
          type: 'agent',
          message: `[Step ${step} • Act] ${result.summary}`,
          ...(result.scraped ? { scraped: result.scraped } : {})
        });

        if (step === MAX_AGENT_STEPS) {
          appendLog({
            type: 'error',
            message: `[Stopped] Reached maximum autonomous steps (${MAX_AGENT_STEPS}). Send a follow-up to continue.`
          });
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && !cancelledRef.current) {
        appendLog({
          type: 'error',
          message: `[Error] ${err.message}`
        });
      }
    } finally {
      abortRef.current = null;
      setIsRunning(false);
      setCurrentStep('idle');
    }
  };

  const steps = [
    { id: 'observe', label: 'Observe', icon: Eye },
    { id: 'reason', label: 'Reason', icon: Brain },
    { id: 'act', label: 'Act', icon: MousePointer },
    { id: 'verify', label: 'Verify', icon: CheckCircle2 }
  ];

  return (
    <div
      style={{
        width: '360px',
        height: '100%',
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(20px)',
        borderLeft: '1px solid var(--border-medium)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 50,
        boxShadow: '-6px 0 24px rgba(0, 0, 0, 0.4)',
        userSelect: 'none'
      }}
      className="animate-fade-in"
    >
      {/* Panel Header */}
      <div
        style={{
          padding: '14px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-chrome)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}
          >
            <Sparkles size={16} />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              AI Co-Pilot Panel
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              Autonomous Browser Agent
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button className="btn-icon" onClick={handleClear} title="Clear conversation">
            <Trash2 size={14} />
          </button>
          <button className="btn-icon" onClick={() => setIsSidePanelOpen(false)} title="Close panel">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Active Tab State Bar */}
      <div
        style={{
          padding: '10px 14px',
          background: 'var(--bg-card)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Active Viewport
          </span>
          <span style={{ fontSize: '10px', color: isAiReady ? '#10b981' : '#f59e0b', display: 'flex', alignItems: 'center', gap: '3px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isAiReady ? '#10b981' : '#f59e0b' }} />
            {aiStatusLabel}
          </span>
        </div>
        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {activeTab?.title || 'New Tab'}
        </div>
      </div>

      {/* ReAct Loop Status Badges */}
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--bg-chrome)'
        }}
      >
        {steps.map(s => {
          const Icon = s.icon;
          const isActive = currentStep === s.id;
          return (
            <div
              key={s.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
                opacity: isActive ? 1 : 0.45,
                transition: 'all 0.2s ease'
              }}
            >
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  background: isActive ? 'var(--accent-primary)' : 'var(--bg-surface-elevated)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: isActive ? '#fff' : 'var(--text-secondary)',
                  boxShadow: isActive ? '0 0 10px var(--accent-glow)' : 'none'
                }}
              >
                <Icon size={13} />
              </div>
              <span style={{ fontSize: '9px', fontWeight: 600, color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Action Logs Stream */}
      <div
        style={{
          flex: 1,
          padding: '14px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          userSelect: 'text'
        }}
      >
        {logs.map((log, idx) => (
          <div
            key={idx}
            style={{
              padding: '8px 10px',
              borderRadius: '8px',
              background: log.type === 'user'
                ? 'rgba(99, 102, 241, 0.15)'
                : log.type === 'pause'
                  ? 'rgba(245, 158, 11, 0.12)'
                  : 'rgba(30, 41, 59, 0.4)',
              border: log.type === 'user'
                ? '1px solid rgba(99, 102, 241, 0.3)'
                : log.type === 'pause'
                  ? '1px solid rgba(245, 158, 11, 0.35)'
                  : '1px solid var(--border-subtle)',
              lineHeight: '1.45',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px', fontSize: '10px', opacity: 0.6 }}>
              <span>{log.type.toUpperCase()}</span>
              <span>{log.time}</span>
            </div>
            <div
              style={{
                color: log.type === 'success'
                  ? '#34d399'
                  : log.type === 'user'
                    ? '#a5b4fc'
                    : log.type === 'pause'
                      ? '#fbbf24'
                      : log.type === 'error'
                        ? '#f87171'
                        : 'var(--text-primary)'
              }}
            >
              {log.message}
            </div>

            {log.scraped && (
              <div style={{ marginTop: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                    {log.scraped.format.toUpperCase()} OUTPUT
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleCopyScrape(log.scraped.formatted, idx)}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '2px 6px',
                        fontSize: '10px',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Copy size={11} />
                      {copiedIdx === idx ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadScrape(log.scraped)}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '2px 6px',
                        fontSize: '10px',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Download size={11} />
                      Save
                    </button>
                  </div>
                </div>
                <pre
                  style={{
                    margin: 0,
                    maxHeight: '160px',
                    overflow: 'auto',
                    padding: '6px',
                    borderRadius: '6px',
                    background: 'rgba(0,0,0,0.28)',
                    fontSize: '10px',
                    color: 'var(--text-secondary)'
                  }}
                >
                  {log.scraped.formatted}
                </pre>
              </div>
            )}
          </div>
        ))}
        <div ref={logsEndRef} />
      </div>

      {/* Human-in-the-Loop Safeguard Notice */}
      <div
        style={{
          padding: '8px 12px',
          margin: '0 12px 8px 12px',
          borderRadius: '8px',
          background: 'rgba(245, 158, 11, 0.1)',
          border: '1px solid rgba(245, 158, 11, 0.25)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '10px',
          color: '#fbbf24'
        }}
      >
        <ShieldCheck size={14} />
        <span>Autonomous Browser Agent active. Pauses for logins, OTPs & payments.</span>
      </div>

      {/* Prompt Input Footer */}
      <form
        onSubmit={handleSend}
        style={{
          padding: '12px',
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-chrome)',
          display: 'flex',
          gap: '8px'
        }}
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Instruct AI agent (browse, search, scrape, interact)..."
          className="input-field"
          style={{ flex: 1, fontSize: '12px' }}
          disabled={isRunning}
        />
        {isRunning ? (
          <button
            type="button"
            onClick={handleStop}
            style={{
              background: '#ef4444',
              border: 'none',
              color: '#fff',
              borderRadius: '8px',
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title="Stop Autonomous Run"
          >
            <Square size={14} />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!prompt.trim()}
            style={{
              background: 'var(--accent-primary)',
              border: 'none',
              color: '#fff',
              borderRadius: '8px',
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: !prompt.trim() ? 'not-allowed' : 'pointer',
              opacity: !prompt.trim() ? 0.5 : 1
            }}
            title="Send Instruction"
          >
            <Send size={15} />
          </button>
        )}
      </form>
    </div>
  );
}
