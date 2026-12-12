export function ProjectDetailsEditor({ details }: { details: any }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-zinc-300">Project Details</h4>
      <div>
        <label className="text-xs text-zinc-400">Working Title</label>
        <p className="text-sm text-zinc-200">{details.title || 'Working title coming...'}</p>
      </div>
      <div>
        <label className="text-xs text-zinc-400">Genre</label>
        <p className="text-sm text-zinc-200">{details.genre || 'Not specified'}</p>
      </div>
    </div>
  );
}

export default ProjectDetailsEditor;
