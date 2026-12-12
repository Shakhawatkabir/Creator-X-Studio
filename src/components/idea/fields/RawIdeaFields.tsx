export function RawIdeaFields({ ideaData }: { ideaData: any }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs text-zinc-400">Title</label>
        <p className="text-sm text-zinc-200">{ideaData.title}</p>
      </div>
      <div>
        <label className="text-xs text-zinc-400">Idea Type</label>
        <p className="text-sm text-zinc-200">{ideaData.type || 'Untitled'}</p>
      </div>
    </div>
  );
}

export default RawIdeaFields;
