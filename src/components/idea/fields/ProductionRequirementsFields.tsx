export function ProductionRequirementsFields({ requirements }: { requirements: any }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-zinc-300">Production Requirements</h4>
      <div>
        <label className="text-xs text-zinc-400">Format</label>
        <p className="text-sm text-zinc-200">{requirements.format || 'Standard'}</p>
      </div>
      <div>
        <label className="text-xs text-zinc-400">Budget Range</label>
        <p className="text-sm text-zinc-200">{requirements.budget || 'Standard Budget'}</p>
      </div>
    </div>
  );
}

export default ProductionRequirementsFields;
