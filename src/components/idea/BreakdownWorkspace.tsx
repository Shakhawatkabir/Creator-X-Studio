import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Film,
  Layers,
  Plus,
  Settings2,
  Square,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { ProductionElementItem } from '../../types/studio';

export function BreakdownWorkspace({ onNotify }: { onNotify: (msg: string) => void }) {
  const {
    project,
    ensureDefaultBreakdownCategories,
    addBreakdownCategory,
    renameBreakdownCategory,
    toggleBreakdownCategory,
    addProductionElement,
    updateProductionElement,
    deleteProductionElement,
  } = useStudioStore();

  const [selectedSceneId, setSelectedSceneId] = useState<string>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [configOpen, setConfigOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newElementName, setNewElementName] = useState('');
  const [newElementCatId, setNewElementCatId] = useState('');
  const [newElementQty, setNewElementQty] = useState(1);

  useEffect(() => {
    if (!(project.breakdownCategories ?? []).length) {
      ensureDefaultBreakdownCategories();
    }
  }, [project.id, project.breakdownCategories, ensureDefaultBreakdownCategories]);

  const categories = useMemo(
    () => [...(project.breakdownCategories ?? [])].sort((a, b) => a.order - b.order),
    [project.breakdownCategories]
  );
  const enabledCategories = useMemo(
    () => categories.filter((c) => c.enabled),
    [categories]
  );
  const elements = project.productionElements ?? [];

  const filteredElements = useMemo(() => {
    return elements.filter((el) => {
      if (selectedCategoryId !== 'all' && el.categoryId !== selectedCategoryId) return false;
      if (selectedSceneId !== 'all' && !el.sceneIds.includes(selectedSceneId)) return false;
      return true;
    });
  }, [elements, selectedCategoryId, selectedSceneId]);

  const activeCategoryId = newElementCatId || enabledCategories[0]?.id || categories[0]?.id || '';

  const handleAddElement = () => {
    const clean = newElementName.trim();
    if (!clean || !activeCategoryId) return;
    const cat = categories.find((c) => c.id === activeCategoryId);
    const sceneIds =
      selectedSceneId !== 'all'
        ? [selectedSceneId]
        : project.scenes[0]?.id
          ? [project.scenes[0].id]
          : [];
    addProductionElement({
      categoryId: activeCategoryId,
      name: clean,
      quantity: Math.max(1, Number(newElementQty) || 1),
      department: cat?.name || 'General',
      status: 'planned',
      sceneIds,
      provenance: 'user_provided',
    });
    setNewElementName('');
    setNewElementQty(1);
    onNotify(`Added "${clean}" to ${cat?.name || 'Breakdown'}.`);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      {/* Header & Configurable Taxonomy Toggle */}
      <div className="p-4 rounded-xl bg-[#121215] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#F04B5B]" />
            <span>Scene Breakdown &amp; Configurable Production Elements</span>
          </h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Mode: <strong className="text-zinc-200 uppercase">{project.productionMode || 'ai'}</strong> · Track reusable props, VFX, SFX, wardrobe, and department handoffs linked to stable Scene IDs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSceneId}
            onChange={(e) => setSelectedSceneId(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] text-zinc-200"
          >
            <option value="all">All Scenes ({project.scenes.length})</option>
            {project.scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                S{String(sc.order).padStart(2, '0')} · {sc.title}
              </option>
            ))}
          </select>

          <select
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] text-zinc-200"
          >
            <option value="all">All Categories ({elements.length})</option>
            {enabledCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setConfigOpen((v) => !v)}
            className={`h-8 px-3 rounded-lg border text-[11px] inline-flex items-center gap-1.5 cursor-pointer ${
              configOpen
                ? 'bg-[#F04B5B]/20 border-[#F04B5B]/45 text-white'
                : 'bg-white/[0.05] border-white/10 text-zinc-200 hover:bg-white/[0.1]'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Configure Categories</span>
          </button>
        </div>
      </div>

      {/* Configurable Breakdown Taxonomy Drawer */}
      {configOpen && (
        <div className="p-4 rounded-xl bg-[#121215] border border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-white text-[12px]">
              Configurable Breakdown Categories (Add, Rename, Enable/Disable)
            </span>
            <div className="flex items-center gap-1.5">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New custom category..."
                className="h-7 px-2.5 rounded bg-[#09090B] border border-white/15 text-[11px] text-white w-44"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCategoryName.trim()) return;
                  addBreakdownCategory(newCategoryName.trim());
                  setNewCategoryName('');
                  onNotify('Added custom breakdown category.');
                }}
                className="h-7 px-2.5 rounded bg-[#F04B5B] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="p-2 rounded-lg bg-[#09090B] border border-white/[0.07] flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => toggleBreakdownCategory(cat.id, !cat.enabled)}
                  className="text-zinc-300 hover:text-white cursor-pointer shrink-0"
                  title={cat.enabled ? 'Disable category' : 'Enable category'}
                >
                  {cat.enabled ? (
                    <CheckSquare className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-600" />
                  )}
                </button>
                <input
                  value={cat.name}
                  onChange={(e) => renameBreakdownCategory(cat.id, e.target.value)}
                  className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-200 focus:outline-none border-b border-transparent focus:border-[#F04B5B]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add New Production Element Bar */}
      <div className="p-3.5 rounded-xl bg-[#121215] border border-white/[0.08] flex flex-wrap items-center gap-2">
        <select
          value={activeCategoryId}
          onChange={(e) => setNewElementCatId(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] text-white"
        >
          {enabledCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          value={newElementName}
          onChange={(e) => setNewElementName(e.target.value)}
          placeholder="Add breakdown element (e.g., Hero Beacon Case, Rain Rig, Rover Helmet VFX)..."
          className="flex-1 min-w-[200px] h-8 px-3 rounded-lg bg-[#09090B] border border-white/10 text-[11.5px] text-white focus:outline-none focus:border-[#F04B5B]"
        />
        <input
          type="number"
          min={1}
          max={999}
          value={newElementQty}
          onChange={(e) => setNewElementQty(Math.max(1, Number(e.target.value) || 1))}
          className="w-16 h-8 px-2 rounded-lg bg-[#09090B] border border-white/10 text-[11px] font-mono text-white text-center"
          title="Quantity"
        />
        <button
          type="button"
          onClick={handleAddElement}
          className="h-8 px-3.5 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Element</span>
        </button>
      </div>

      {/* Elements Table */}
      {filteredElements.length === 0 ? (
        <div className="p-8 rounded-xl bg-[#121215] border border-dashed border-white/[0.1] text-center space-y-1.5">
          <Film className="w-6 h-6 text-zinc-500 mx-auto" />
          <div className="text-[12.5px] font-medium text-zinc-200">
            No breakdown elements added for this filter yet
          </div>
          <p className="text-[11px] text-zinc-500">
            Add Props, VFX, SFX, Wardrobe, or Location elements above to link them to specific Scene IDs.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-[#121215] border border-white/[0.08] overflow-hidden">
          <div className="divide-y divide-white/[0.06]">
            {filteredElements.map((el) => {
              const cat = categories.find((c) => c.id === el.categoryId);
              return (
                <div
                  key={el.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-white/[0.02]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-medium text-zinc-300">
                        {cat?.name || el.department}
                      </span>
                      <span className="font-semibold text-[12px] text-white">{el.name}</span>
                      <span className="font-mono text-[10px] text-zinc-400">Qty: {el.quantity}</span>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-[9.5px] font-mono text-cyan-300">
                        {el.provenance}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-400">
                      <span>Scenes:</span>
                      {el.sceneIds.length === 0 ? (
                        <span className="text-zinc-500">Global / Unassigned</span>
                      ) : (
                        el.sceneIds.map((sid) => {
                          const sc = project.scenes.find((s) => s.id === sid);
                          return (
                            <span
                              key={sid}
                              className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 font-mono text-zinc-300"
                            >
                              {sc ? `S${String(sc.order).padStart(2, '0')}` : sid}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={el.status}
                      onChange={(e) =>
                        updateProductionElement(el.id, {
                          status: e.target.value as ProductionElementItem['status'],
                        })
                      }
                      className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[10.5px] text-zinc-200"
                    >
                      <option value="planned">Planned</option>
                      <option value="ready">Ready</option>
                      <option value="missing">Missing</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteProductionElement(el.id)}
                      title="Delete Element"
                      className="h-7 w-7 rounded bg-white/[0.04] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Mode-Gated Live-Action / Hybrid Production Planning Note */}
      {(project.productionMode === 'live-action' || project.productionMode === 'hybrid') && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 space-y-1">
          <div className="font-semibold text-amber-100">
            Optional {project.productionMode === 'hybrid' ? 'Hybrid' : 'Live-Action'} Production Planning Active
          </div>
          <p>
            Track physical shoot departments, props quantities, safety/stunt flags, and scene-linked elements above. AI-only stages remain unlocked and never blocked by optional physical paperwork.
          </p>
        </div>
      )}
    </div>
  );
}
