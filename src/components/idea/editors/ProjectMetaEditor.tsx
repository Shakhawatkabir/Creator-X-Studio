export function ProjectMetaEditor({ metadata }: { metadata: any }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-zinc-300">Project Metadata</h4>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-zinc-400">Category</label>
          <p className="text-sm text-zinc-200">{metadata.category || 'General'}</p>
        </div>
        <div>
          <label className="text-xs text-zinc-400">Priority</label>
          <p className="text-sm text-zinc-200">{metadata.priority || 'Medium'}</p>
        </div>
      </div>
    </div>
  );
}

export default ProjectMetaEditor;
