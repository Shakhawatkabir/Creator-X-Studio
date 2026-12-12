import { Loader2, CheckCircle } from 'lucide-react';

export function IdeaLabStatusBar({ 
  isGenerating = false, 
  progress = 0,
  stepName = '',
}: { 
  isGenerating?: boolean; 
  progress?: number; 
  stepName?: string;
}) {
  return (
    <div className="space-y-2">
      {isGenerating && (
        <>
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />
            <span>{stepName}</span>
          </div>
          <div className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div 
              className="h-full bg-cyan-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </>
      )}
      {!isGenerating && (
        <p className="text-xs text-zinc-400 flex items-center gap-2">
          <CheckCircle className="w-3 h-3 text-cyan-400" />
          Ready to generate ideas
        </p>
      )}
    </div>
  );
}

export default IdeaLabStatusBar;
