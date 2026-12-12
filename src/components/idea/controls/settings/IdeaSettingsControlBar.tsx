import { Sparkles } from 'lucide-react';

export function IdeaSettingsControlBar({ onSettingsChange }: { onSettingsChange: (next: any) => void }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-zinc-300">Regenerate Settings</h4>
        <Sparkles className="w-4 h-4 text-cyan-400" />
      </div>
      <p className="text-xs text-zinc-500">Click to regenerate production requirements for current output type.</p>
    </div>
  );
}

export default IdeaSettingsControlBar;
