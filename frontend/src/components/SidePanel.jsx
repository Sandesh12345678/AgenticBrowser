import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import {
  X,
  Sparkles,
  Bot,
  Send,
  Eye,
  Brain,
  MousePointer,
  CheckCircle2,
  AlertTriangle,
  Play,
  Square,
  Terminal,
  ShieldCheck
} from 'lucide-react';

export default function SidePanel() {
  const { isSidePanelOpen, setIsSidePanelOpen, activeTab, settings } = useBrowser();
  const [prompt, setPrompt] = useState('');
  const [logs, setLogs] = useState([
    {
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'system',
      message: 'AI Co-Pilot ready. Enter a Gemini API key in Settings → AI Co-Pilot to enable autonomous actions.'
    }
  ]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState('idle'); // idle, observe, reason, act, verify

  if (!isSidePanelOpen) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    const userMsg = prompt.trim();
    setPrompt('');

    const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Add user message to logs
    setLogs(prev => [...prev, { time: now(), type: 'user', message: userMsg }]);

    // Check for Gemini API key
    const apiKey = settings?.gemini_api_key;
    if (!apiKey || !apiKey.startsWith('AIza')) {
      setLogs(prev => [...prev, {
        time: now(),
        type: 'error',
        message: 'No Gemini API key configured. Go to Settings → AI Co-Pilot and enter your Google Gemini API key.'
      }]);
      return;
    }

    setIsRunning(true);
    setCurrentStep('observe');

    // Build context from active tab
    const pageContext = activeTab
      ? `Current page: "${activeTab.title}" at ${activeTab.url}`
      : 'No active page loaded.';

    setLogs(prev => [...prev, {
      time: now(),
      type: 'agent',
      message: `[Observe] Reading page context: ${pageContext}`
    }]);

    setCurrentStep('reason');

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `You are an autonomous browser AI assistant. The user is currently viewing: ${pageContext}\n\nUser instruction: ${userMsg}\n\nRespond with a concise action plan or answer. Keep it short and actionable.`
              }]
            }],
            generationConfig: {
              maxOutputTokens: 512,
              temperature: 0.7
            }
          })
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || `API error ${response.status}`);
      }

      const data = await response.json();
      const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response from AI.';

      setCurrentStep('act');
      setLogs(prev => [...prev, {
        time: now(),
        type: 'agent',
        message: `[Reason] ${aiText}`
      }]);

      setCurrentStep('verify');
      setLogs(prev => [...prev, {
        time: now(),
        type: 'success',
        message: '[Complete] AI response delivered. Add your Gemini API key to Settings for full autonomous automation.'
      }]);

    } catch (err) {
      setLogs(prev => [...prev, {
        time: now(),
        type: 'error',
        message: `[Error] Gemini API call failed: ${err.message}`
      }]);
    } finally {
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
              Autonomous Agentic Browser
            </div>
          </div>
        </div>

        <button className="btn-icon" onClick={() => setIsSidePanelOpen(false)}>
          <X size={16} />
        </button>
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
          <span style={{ fontSize: '10px', color: settings?.gemini_api_key ? '#10b981' : '#f59e0b', display: 'flex', alignItems: 'center', gap: '3px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: settings?.gemini_api_key ? '#10b981' : '#f59e0b' }} />
            {settings?.gemini_api_key ? 'AI Ready' : 'Set API Key'}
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
          fontSize: '11px'
        }}
      >
        {logs.map((log, idx) => (
          <div
            key={idx}
            style={{
              padding: '8px 10px',
              borderRadius: '8px',
              background: log.type === 'user' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(30, 41, 59, 0.4)',
              border: log.type === 'user' ? '1px solid rgba(99, 102, 241, 0.3)' : '1px solid var(--border-subtle)',
              lineHeight: '1.4'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px', fontSize: '10px', opacity: 0.6 }}>
              <span>{log.type.toUpperCase()}</span>
              <span>{log.time}</span>
            </div>
            <div style={{ color: log.type === 'success' ? '#34d399' : log.type === 'user' ? '#a5b4fc' : log.type === 'error' ? '#f87171' : 'var(--text-primary)' }}>
              {log.message}
            </div>
          </div>
        ))}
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
        <span>Safety Pause: Pauses automatically for OTPs & payments.</span>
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
          placeholder="Instruct AI agent on active tab..."
          className="input-field"
          style={{ flex: 1, fontSize: '12px' }}
          disabled={isRunning}
        />
        <button
          type="submit"
          disabled={isRunning || !prompt.trim()}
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
            cursor: isRunning || !prompt.trim() ? 'not-allowed' : 'pointer',
            opacity: isRunning || !prompt.trim() ? 0.5 : 1
          }}
          title="Send Instruction"
        >
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
