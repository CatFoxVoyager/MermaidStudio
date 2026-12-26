import { useState, useEffect } from 'react';
import { Loader2, Cpu, Download, Trash2, Wifi, WifiOff } from 'lucide-react';
import {
  getModelConfig,
  checkWebGPUSupport,
  isModelLoaded,
  loadModel,
  unloadModel,
  testConnection,
} from '@/services/ai/providers';
import { Modal } from '@/components/shared/Modal';

interface Props {
  onClose: () => void;
}

export function AISettingsModal({ onClose }: Props) {
  const [webgpuStatus, setWebgpuStatus] = useState<
    'checking' | 'supported' | 'unsupported' | 'loaded' | 'loading'
  >('checking');
  const [webgpuLoadProgress, setWebgpuLoadProgress] = useState(0);
  const [webgpuMessage, setWebgpuMessage] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const model = getModelConfig();

  useEffect(() => {
    checkWebGPUSupport().then(result => {
      if (result.supported) {
        setWebgpuStatus(isModelLoaded() ? 'loaded' : 'supported');
      } else {
        setWebgpuStatus('unsupported');
        setWebgpuMessage(result.reason ?? '');
      }
    });
  }, []);

  async function handleLoad() {
    if (webgpuStatus === 'loading') return;
    setWebgpuStatus('loading');
    setWebgpuLoadProgress(0);
    try {
      await loadModel(p => {
        setWebgpuLoadProgress(Math.round(p.progress * 100));
        setWebgpuMessage(p.text);
      });
      setWebgpuStatus('loaded');
      setWebgpuMessage('');
    } catch (e) {
      setWebgpuStatus('supported');
      setWebgpuMessage(e instanceof Error ? e.message : 'Failed to load model');
    }
  }

  async function handleUnload() {
    await unloadModel();
    setWebgpuStatus('supported');
    setWebgpuMessage('');
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    const result = await testConnection();
    setTestResult(result);
    setTesting(false);
  }

  const footer = (
    <div className="flex items-center justify-between gap-3">
      <button
        onClick={handleTest}
        disabled={testing}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-all duration-150 disabled:opacity-50"
        style={{
          background: 'var(--surface-base)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        {testing ? <Loader2 size={12} className="animate-spin" /> : <Wifi size={12} />}
        {testing ? 'Checking...' : 'Check WebGPU'}
      </button>
      <button
        onClick={onClose}
        className="px-4 py-2 rounded-lg text-xs font-semibold transition-all hover:opacity-90"
        style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
      >
        Close
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title="AI Model"
      subtitle="One model runs locally in your browser via WebGPU"
      size="lg"
      footer={footer}
    >
      <div className="ai-zone p-5 space-y-5 overflow-y-auto overflow-x-visible max-h-[calc(100vh/var(--ui-scale)/200px)]">
        <div>
          <p
            className="text-[11px] font-semibold uppercase tracking-wider mb-2.5"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Model
          </p>
          <div
            className="flex items-start gap-1.5 px-4 py-3.5 rounded-xl border"
            style={{
              background: 'var(--surface-base)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Cpu size={13} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <span className="text-xs font-semibold leading-tight">{model.label}</span>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-tertiary)' }}>
                {model.description}
              </p>
            </div>
          </div>
        </div>

        <div
          className="rounded-xl border p-3.5 space-y-2.5"
          style={{
            background:
              webgpuStatus === 'unsupported' ? 'var(--danger-dim)' : 'var(--surface-base)',
            borderColor:
              webgpuStatus === 'unsupported'
                ? 'color-mix(in srgb, var(--danger) 30%, transparent)'
                : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              WebGPU Model Status
            </span>
            {webgpuStatus === 'loaded' && (
              <span
                className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                style={{ background: 'var(--success-dim)', color: 'var(--success)' }}
              >
                Loaded & Ready
              </span>
            )}
            {webgpuStatus === 'supported' && (
              <span
                className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                style={{ background: 'var(--info-dim)', color: 'var(--info)' }}
              >
                Ready to Load
              </span>
            )}
            {webgpuStatus === 'loading' && (
              <span
                className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                style={{ background: 'var(--warning-dim)', color: 'var(--warning)' }}
              >
                Loading... {webgpuLoadProgress}%
              </span>
            )}
            {webgpuStatus === 'checking' && (
              <Loader2
                size={12}
                className="animate-spin"
                style={{ color: 'var(--text-tertiary)' }}
              />
            )}
          </div>

          {webgpuStatus === 'loading' && (
            <div
              className="w-full h-1.5 rounded-full overflow-hidden"
              style={{ background: 'var(--surface-floating)' }}
            >
              <div
                className="h-full transition-all duration-300 rounded-full"
                style={{ width: `${webgpuLoadProgress}%`, background: 'var(--accent)' }}
              />
            </div>
          )}

          {webgpuMessage && webgpuStatus !== 'loaded' && (
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-tertiary)' }}>
              {webgpuMessage}
            </p>
          )}

          {webgpuStatus === 'unsupported' && (
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--danger)' }}>
              {webgpuMessage}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            {webgpuStatus === 'supported' && (
              <button
                onClick={handleLoad}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all hover:opacity-90"
                style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                <Download size={10} />
                Load Model
              </button>
            )}
            {webgpuStatus === 'loaded' && (
              <button
                onClick={handleUnload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-all"
                style={{
                  background: 'var(--surface-floating)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Trash2 size={10} />
                Unload Model
              </button>
            )}
          </div>
        </div>

        {testResult && (
          <div
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs"
            style={{
              background: testResult.ok ? 'var(--success-dim)' : 'var(--danger-dim)',
              color: testResult.ok ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {testResult.ok ? <Wifi size={13} /> : <WifiOff size={13} />}
            {testResult.message}
          </div>
        )}
      </div>
    </Modal>
  );
}
