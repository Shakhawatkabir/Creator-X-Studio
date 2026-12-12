import { Sparkles } from 'lucide-react';

export function MasterPromptSection({ onRegenerate }: { onRegenerate: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-zinc-300">Master Prompt</h4>
        <Sparkles 
          onClick={onRegenerate}
          className="w-4 h-4 text-cyan-400 cursor-pointer hover:text-cyan-300" 
        />
      </div>
      <p className="text-xs text-zinc-500">Click the sparkles icon to regenerate prompts.</p>
    </div>
  );
}

export default MasterPromptSection;
