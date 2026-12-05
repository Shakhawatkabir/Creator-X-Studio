import { useState } from 'react';
import { CheckCircle2, RefreshCw, Server, X, XCircle } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { checkLocalBridge, type BridgeHealth } from '../../services/aiEngine';

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    engineSettings,
    updateEngineSettings,
    setLocalBridgeOnline,
  } = useStudioStore();
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<BridgeHealth | null>(null);

  if (!settingsOpen) return null;

  const handleTestBridge = async () => {
    setChecking(true);
    const res = await checkLocalBridge(engineSettings);
    setHealth(res);
    setLocalBridgeOnline(res.online);
    setChecking(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#16181f] border border-[#2c303a] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#262a34] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              AI Engines & Local Open-Source Tools (Upscayl / Ollama / ComfyUI / FFmpeg)
            </h2>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Local Bridge Section */}
          <div className="p-3.5 rounded-lg bg-[#1c1f27] border border-[#2a2e38] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-zinc-100">Local Bridge Server (Free Local Hardware)</h3>
                <p className="text-zinc-400 mt-0.5">
                  Run <code className="text-cyan-300 bg-zinc-900 px-1.5 py-0.5 rounded">npm run bridge</code> to unlock Ollama, ComfyUI, Upscayl-NCNN, Local Audio & FFmpeg.
                </p>
              </div>
              <button
                onClick={handleTestBridge}
                disabled={checking}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                Test Connection
              </button>
            </div>

            {health && (
              <div className="flex flex-wrap gap-2 pt-1">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${health.online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                  {health.online ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                  Bridge {health.online ? 'Online' : 'Offline'}
                </span>
                {health.services &&
                  Object.entries(health.services).map(([name, ok]) => (
                    <span
                      key={name}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded uppercase text-[10px] ${
                        ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {name}: {ok ? 'OK' : 'OFF'}
                    </span>
                  ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="space-y-1">
                <span className="text-zinc-400">Local Bridge URL</span>
                <input
                  value={engineSettings.localBridgeUrl}
                  onChange={(e) => updateEngineSettings({ localBridgeUrl: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Ollama URL (LLM)</span>
                <input
                  value={engineSettings.ollamaUrl}
                  onChange={(e) => updateEngineSettings({ ollamaUrl: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Ollama Model</span>
                <input
                  value={engineSettings.ollamaModel}
                  onChange={(e) => updateEngineSettings({ ollamaModel: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">ComfyUI URL (Flux / Wan / LTX)</span>
                <input
                  value={engineSettings.comfyUiUrl}
                  onChange={(e) => updateEngineSettings({ comfyUiUrl: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Upscayl-NCNN Binary Path</span>
                <input
                  value={engineSettings.upscaylBinaryPath}
                  onChange={(e) => updateEngineSettings({ upscaylBinaryPath: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Local Audio URL (Kokoro / ACE-Step)</span>
                <input
                  value={engineSettings.localAudioUrl}
                  onChange={(e) => updateEngineSettings({ localAudioUrl: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
            </div>
          </div>

          {/* Optional Free Cloud Keys */}
          <div className="p-3.5 rounded-lg bg-[#1c1f27] border border-[#2a2e38] space-y-3">
            <div>
              <h3 className="font-semibold text-zinc-100">Optional Free-Tier Cloud Keys (Web Mode)</h3>
              <p className="text-zinc-400 mt-0.5">
                Leave blank to use zero-key free web endpoints (Pollinations Flux & Text) + browser Web Speech/Audio.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-zinc-400">Gemini API Key</span>
                <input
                  type="password"
                  value={engineSettings.geminiApiKey}
                  onChange={(e) => updateEngineSettings({ geminiApiKey: e.target.value })}
                  placeholder="Optional"
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Groq API Key</span>
                <input
                  type="password"
                  value={engineSettings.groqApiKey}
                  onChange={(e) => updateEngineSettings({ groqApiKey: e.target.value })}
                  placeholder="Optional"
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Hugging Face Token</span>
                <input
                  type="password"
                  value={engineSettings.huggingfaceToken}
                  onChange={(e) => updateEngineSettings({ huggingfaceToken: e.target.value })}
                  placeholder="Optional"
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
