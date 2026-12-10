import { useState } from 'react';
import { OriginTracer } from './components/OriginTracer.jsx';
import {
  Settings, UserSearch, Lightbulb, Gamepad2,
  ArrowRight, AlertTriangle, KeyRound, User
} from 'lucide-react';

import { ApiKeyModal } from './components/ApiKeyModal.jsx';
import { PdfUploader } from './components/PdfUploader.jsx';
import { LoadingScreen } from './components/LoadingScreen.jsx';
import { Results } from './components/Results.jsx';
import { Card, Label } from './components/UI.jsx';
import {
  getApiKey, getSelectedProvider, getSelectedModel, PROVIDERS, MODELS, estimateRunCost,
} from './lib/api.js';
import { prepareIdentities, runAnalysis } from './lib/analysis.js';
import { parseAuthorNames } from './lib/identity.js';
import { IdentityConfirmation } from './components/IdentityConfirmation.jsx';



// ── Header ────────────────────────────────────────────────
function Header({ onOpenSettings }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <a href={import.meta.env.BASE_URL} className="logo">
          Review<span>Review</span>
        </a>
        <button
          id="settings-btn"
          className="btn btn-ghost"
          onClick={onOpenSettings}
          aria-label="Open API settings"
          style={{ borderRadius: 'var(--radius-md)', gap: 6, fontSize: 13 }}
        >
          <Settings size={16} />
          Settings
        </button>
      </div>
    </header>
  );
}

// ── Tabs ──────────────────────────────────────────────────
const TABS = [
  { id: 'origins', label: 'Trace an Idea', Icon: Lightbulb, available: true },
  { id: 'evaluate', label: 'Evaluate Reviewer', Icon: UserSearch, available: true },
  { id: 'suggest',  label: 'Suggest Reviewers', Icon: Lightbulb, available: false },
  { id: 'game',     label: 'AI or Human?',       Icon: Gamepad2,  available: false },
];

function TabBar({ activeTab, onTabChange }) {
  return (
    <nav className="tab-bar" role="tablist" aria-label="App sections">
      {TABS.map(tab => (
        <button
          key={tab.id}
          id={`tab-${tab.id}`}
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-disabled={!tab.available || undefined}
          className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => tab.available && onTabChange(tab.id)}
          style={{ opacity: tab.available ? 1 : 0.55, cursor: tab.available ? 'pointer' : 'default' }}
          title={tab.available ? '' : 'Coming soon'}
        >
          <tab.Icon size={14} />
          {tab.label}
          {!tab.available && <span className="coming-soon">Soon</span>}
        </button>
      ))}
    </nav>
  );
}

// ── Evaluate tab ──────────────────────────────────────────
function EvaluateTab() {
  const [paperText, setPaperText] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerAffiliation, setReviewerAffiliation] = useState('');
  const [authorNames, setAuthorNames] = useState('');
  const [preparation, setPreparation] = useState(null);
  const [phase, setPhase] = useState('idle');
  const busy = phase === 'loading' || phase === 'identifying';
  const [currentStep, setCurrentStep] = useState('extract');
  const [statusMsg, setStatusMsg] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const provider = getSelectedProvider();
  const model    = getSelectedModel(provider);
  const apiKey   = getApiKey(provider);
  const hasKey   = !!(apiKey && PROVIDERS[provider]?.validate(apiKey));
  const costEst  = hasKey ? estimateRunCost(provider, model) : null;
  const canAnalyze =
    hasKey &&
    paperText.trim().length > 50 &&
    reviewerName.trim().length >= 2 &&
    !busy;

  const prepare = async () => {
    if (!canAnalyze) return;
    setPhase('identifying');
    setError('');
    setResult(null);
    try {
      const prepared = await prepareIdentities({
        paperText, reviewerName, reviewerAffiliation,
        authorNames: parseAuthorNames(authorNames), provider, model, apiKey,
        onStatus: setStatusMsg,
      });
      setPreparation(prepared);
      setAuthorNames(prepared.people.slice(1).map(p => p.name).join('\n'));
      setPhase('confirming');
    } catch (e) {
      setError(e.message || 'Unable to identify researchers. Please try again.');
      setPhase('error');
    }
  };

  const analyze = async (people, selfReview) => {
    setPhase('loading');
    setError('');
    setResult(null);
    try {
      const parsed = await runAnalysis({
        paperText, paperTitle: preparation.paperTitle, people, selfReview,
        provider, model, apiKey, onStep: setCurrentStep, onStatus: setStatusMsg,
      });
      setResult(parsed);
      setPhase('done');
    } catch (e) {
      setError(e.message || 'Analysis failed. Please try again.');
      setPhase('error');
    }
  };

  const updatePaperText = text => {
    setPaperText(text);
    setAuthorNames('');
    setPreparation(null);
  };

  const reset = () => {
    setPhase('idle');
    setResult(null);
    setPaperText('');
    setReviewerName('');
    setReviewerAffiliation('');
    setAuthorNames('');
    setPreparation(null);
    setError('');
    setCurrentStep('extract');
  };

  return (
    <>
      {/* API key warning */}
      {!hasKey && phase === 'idle' && (
        <div className="api-warning" id="api-key-warning">
          <KeyRound size={15} style={{ flexShrink: 0 }} />
          <span>
            No API key set. Click <strong>Settings</strong> in the header to add your API key.
          </span>
        </div>
      )}

      {/* Input form */}
      {['idle', 'identifying', 'error'].includes(phase) && (
        <Card style={{ marginBottom: '1rem' }} id="input-card">
          <div style={{ marginBottom: '1.25rem' }}>
            <Label>Paper (PDF or text)</Label>
            <PdfUploader
              paperText={paperText}
              setPaperText={updatePaperText}
              disabled={busy}
            />
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <Label>Candidate reviewer name</Label>
            <div style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                <User size={15} style={{ color: 'var(--text-muted)' }} />
              </div>
              <input
                id="reviewer-name-input"
                type="text"
                value={reviewerName}
                onChange={e => setReviewerName(e.target.value)}
                placeholder="e.g. Yoshua Bengio"
                disabled={busy}
                onKeyDown={e => e.key === 'Enter' && prepare()}
                style={{ paddingLeft: 38 }}
              />
            </div>
            <p style={{ marginTop: 5, fontSize: 11, color: 'var(--text-muted)' }}>
              Use the full name. You will confirm their researcher profile before evaluation.
            </p>
          </div>

          <div className="identity-inputs">
            <label htmlFor="reviewer-affiliation">Reviewer affiliation (optional)</label>
            <input id="reviewer-affiliation" value={reviewerAffiliation} onChange={e => setReviewerAffiliation(e.target.value)} placeholder="Institution or research group" disabled={busy} />
            <label htmlFor="author-names">Paper authors (optional; one per line)</label>
            <textarea id="author-names" value={authorNames} onChange={e => setAuthorNames(e.target.value)} rows={3} disabled={busy} placeholder="Leave blank to extract from the manuscript" />
            <p className="section-description">Enter the complete list here to correct extracted names or include authors beyond the PDF extraction limit.</p>
          </div>

          <button
            id="analyze-btn"
            className="btn btn-primary"
            onClick={prepare}
            disabled={!canAnalyze}
            style={{ width: '100%', justifyContent: 'center', padding: '12px 20px', fontSize: 15 }}
          >
            {phase === 'identifying' ? 'Finding researcher profiles…' : 'Find and confirm researchers'}
            <ArrowRight size={16} />
          </button>

          {hasKey && (
            <p style={{ marginTop: 8, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                {PROVIDERS[provider].label} · {MODELS[provider]?.find(m => m.id === model)?.label}
              </span>
              {costEst && (
                <span style={{
                  background: 'var(--info-bg)', color: 'var(--info-fg)',
                  border: '1px solid rgba(99,179,237,0.2)',
                  borderRadius: '999px', padding: '1px 8px', fontSize: 11, fontWeight: 600,
                }}>
                  {costEst.formatted} / run
                </span>
              )}
              <button
                className="btn btn-ghost"
                onClick={() => document.getElementById('settings-btn')?.click()}
                style={{ fontSize: 11, padding: '0 3px', display: 'inline', height: 'auto', color: 'var(--accent-500)', fontFamily: 'var(--font-sans)' }}
              >change</button>
            </p>
          )}
        </Card>
      )}

      {phase === 'identifying' && <p role="status" className="section-description">{statusMsg}</p>}
      {phase === 'confirming' && preparation && (
        <IdentityConfirmation key={preparation.people.map(p => p.name).join('|')} preparation={preparation} onContinue={analyze} onEdit={() => setPhase('idle')} />
      )}

      {/* Loading */}
      {phase === 'loading' && (
        <LoadingScreen currentStep={currentStep} statusMsg={statusMsg} />
      )}

      {/* Error */}
      {phase === 'error' && (
        <div style={{
          padding: '14px 18px', marginBottom: '1rem',
          background: 'var(--red-bg)', border: '1px solid var(--red-border)',
          borderRadius: 'var(--radius-md)', display: 'flex', gap: 12, alignItems: 'flex-start',
        }}>
          <AlertTriangle size={16} style={{ color: 'var(--red-fg)', flexShrink: 0, marginTop: 1 }} />
          <div>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--red-fg)', fontWeight: 600 }}>Analysis failed</p>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--red-fg)', lineHeight: 1.6 }}>{error}</p>
            <button className="btn btn-secondary" style={{ fontSize: 12, padding: '6px 14px' }} onClick={() => setPhase('idle')}>
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      {result && phase === 'done' && <Results result={result} onReset={reset} />}
    </>
  );
}

// ── Coming Soon placeholder ───────────────────────────────
function ComingSoon({ icon: Icon, title, description }) {
  return (
    <Card style={{ textAlign: 'center', padding: '3rem 2rem' }}>
      <div style={{
        width: 56, height: 56, borderRadius: 'var(--radius-lg)',
        background: 'var(--bg-glass)', border: '1px solid var(--border-subtle)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        margin: '0 auto 1rem', color: 'var(--text-secondary)',
      }}>
        <Icon size={24} />
      </div>
      <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>{title}</h3>
      <p style={{ margin: '0 0 1rem', fontSize: 14, color: 'var(--text-secondary)', maxWidth: 360, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.7 }}>
        {description}
      </p>
      <span className="badge badge-amber">Coming soon</span>
    </Card>
  );
}

// ── Root App ──────────────────────────────────────────────
export default function App() {
  const [activeTab, setActiveTab] = useState('origins');
  const [showSettings, setShowSettings] = useState(false);

  return (
    <>
      <Header onOpenSettings={() => setShowSettings(true)} />

      <main className="page-container">
        {/* Hero */}
        <div className="hero">
          <h1 className="hero-title">
            {activeTab === 'origins' ? <>Where did the <span>idea begin?</span></> : <>Who reviews <span>the reviewer?</span></>}
          </h1>
          <p className="hero-subtitle">
            {activeTab === 'origins' ? 'Trace a scientific idea through early sources, competing claims, and the evidence behind them.' : 'AI-powered reviewer suitability analysis for scientific journals — check conflicts of interest, expertise match, and academic connections.'}
          </p>
        </div>

        {/* Tab bar */}
        <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

        {/* Tab content */}
        <div hidden={activeTab !== 'origins'}><OriginTracer onOpenSettings={() => setShowSettings(true)} /></div>
        {/* Keep both tools mounted so switching tabs never discards a run in progress. */}
        <div hidden={activeTab !== 'evaluate'}><EvaluateTab /></div>

        {activeTab === 'suggest' && (
          <ComingSoon
            icon={Lightbulb}
            title="Reviewer Suggester"
            description="Provide a paper and the AI will survey the field to find and rank potential reviewers by expertise and low conflict of interest."
          />
        )}

        {activeTab === 'game' && (
          <ComingSoon
            icon={Gamepad2}
            title="AI or Human?"
            description="We show you a real review excerpt alongside an AI-generated one on a similar topic. Can you tell which is which?"
          />
        )}
      </main>

      {/* Settings modal */}
      {showSettings && <ApiKeyModal onClose={() => setShowSettings(false)} />}
    </>
  );
}
