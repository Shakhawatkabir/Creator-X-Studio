import { useEffect, useState } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { useStudioStore } from '../../../store/useStudioStore';
import { RESOLVE_SHORTCUTS, type ResolveShortcutEntry } from '../../../data/resolveShortcuts';
import {
  clearMediaObjectUrlCache,
  formatBytes,
  getMediaStorageStats,
  purgeUnusedMedia,
} from '../../../utils/mediaDb';

export type UserSectionId =
  | 'ui'
  | 'lang'
  | 'save'
  | 'cache'
  | 'editing'
  | 'color'
  | 'fairlight'
  | 'playback'
  | 'usr_panels'
  | 'metadata'
  | 'shortcuts';

export function UserPrefsSections({
  section,
  search,
  shortcutPage,
  onChangeShortcutPage,
}: {
  section: UserSectionId;
  search: string;
  shortcutPage: 'All' | ResolveShortcutEntry['page'];
  onChangeShortcutPage: (pg: 'All' | ResolveShortcutEntry['page']) => void;
}) {
  const { uiPreferences, updateUIPreferences, projects, project, retrySaveProject } = useStudioStore();
  const [cacheStats, setCacheStats] = useState<{ count: number; totalBytes: number }>({
    count: 0,
    totalBytes: 0,
  });
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  useEffect(() => {
    if (section === 'cache') {
      void getMediaStorageStats().then(setCacheStats);
    }
  }, [section]);

  if (section === 'ui') {
    const UI_CHECKBOXES: {
      key: keyof Pick<
        typeof uiPreferences,
        | 'reloadLastProjectOnStartup'
        | 'optimizeVerticalLayout'
        | 'showFocusIndicators'
        | 'showFontPreviews'
        | 'grayUiBackground'
        | 'grayViewerBackground'
        | 'resizeToSquarePixels'
        | 'showOriginalMediaAspect'
      >;
      label: string;
    }[] = [
      { key: 'reloadLastProjectOnStartup', label: 'Reload last working project on startup' },
      { key: 'optimizeVerticalLayout', label: 'Use optimized UI layouts for vertical video' },
      { key: 'showFocusIndicators', label: 'Show focus indicators in the user interface' },
      { key: 'showFontPreviews', label: 'Show font previews' },
      { key: 'grayUiBackground', label: 'Use gray background for user interface' },
      { key: 'grayViewerBackground', label: 'Use gray background in viewers' },
      { key: 'resizeToSquarePixels', label: 'Resize image in viewer to square pixels' },
      { key: 'showOriginalMediaAspect', label: 'Show original media aspect ratio' },
    ];

    const BOTTOM_CHECKBOXES: {
      key: keyof Pick<
        typeof uiPreferences,
        | 'singleFieldWhenPaused'
        | 'stopOnDroppedFrame'
        | 'stopRenderOnError'
        | 'showPlayheadShadow'
        | 'twoDTimelineScrolling'
        | 'showSafeAreaGuides'
        | 'showSubtitleRegions'
        | 'alwaysShowAiBar'
      >;
      label: string;
    }[] = [
      { key: 'singleFieldWhenPaused', label: 'Output single field when paused' },
      { key: 'stopOnDroppedFrame', label: 'Stop playback when a dropped frame is detected' },
      { key: 'stopRenderOnError', label: 'Stop renders when a frame or clip cannot be processed' },
      { key: 'showPlayheadShadow', label: 'Show playhead shadow' },
      { key: 'twoDTimelineScrolling', label: '2D timeline scrolling' },
      { key: 'showSafeAreaGuides', label: 'Show Safe Area guides in viewers (Action Safe / Title Safe)' },
      { key: 'showSubtitleRegions', label: 'Show subtitle regions in viewers' },
      { key: 'alwaysShowAiBar', label: 'Always show bottom AI Chat Bar across pages' },
    ];

    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Workspace Options</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-2.5">
          {/* Top Language row matching Screenshot 2 */}
          <div className="grid grid-cols-12 items-center gap-3 pb-1">
            <span className="col-span-4 text-right text-zinc-400">Language</span>
            <select
              value={uiPreferences.language}
              onChange={(e) =>
                updateUIPreferences({ language: e.target.value as typeof uiPreferences.language })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1 text-zinc-100"
            >
              <option value="English">English</option>
              <option value="Bengali">বাংলা (Bengali)</option>
              <option value="Banglish">Banglish + English</option>
            </select>
          </div>

          <div className="space-y-2 pl-[18%] sm:pl-[34%]">
            {UI_CHECKBOXES.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(uiPreferences[key])}
                  onChange={(e) => updateUIPreferences({ [key]: e.target.checked })}
                  className="resolve-check"
                />
                <span>{label}</span>
              </label>
            ))}

            {/* Delay viewer display by [0] frames */}
            <div className="flex items-center gap-2 text-zinc-200">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uiPreferences.delayViewerDisplay}
                  onChange={(e) => updateUIPreferences({ delayViewerDisplay: e.target.checked })}
                  className="resolve-check"
                />
                <span>Delay viewer display by</span>
              </label>
              <input
                type="number"
                min={0}
                max={12}
                disabled={!uiPreferences.delayViewerDisplay}
                value={uiPreferences.viewerDelayFrames}
                onChange={(e) =>
                  updateUIPreferences({ viewerDelayFrames: Math.max(0, Math.min(12, Number(e.target.value))) })
                }
                className="w-12 studio-input rounded px-2 py-0.5 text-center font-mono text-zinc-100 disabled:opacity-45"
              />
              <span className="text-zinc-400">frames</span>
            </div>

            {BOTTOM_CHECKBOXES.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(uiPreferences[key])}
                  onChange={(e) => updateUIPreferences({ [key]: e.target.checked })}
                  className="resolve-check"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-12 items-center gap-3 pt-2 border-t border-white/10">
            <span className="col-span-4 text-right text-zinc-400">Timeline sort order</span>
            <select
              value={uiPreferences.timelineSortOrder}
              onChange={(e) =>
                updateUIPreferences({
                  timelineSortOrder: e.target.value as typeof uiPreferences.timelineSortOrder,
                })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1 text-zinc-100"
            >
              <option value="recentlyUsed">Recently used</option>
              <option value="order">Scene Order</option>
              <option value="alphabetical">Alphabetical</option>
              <option value="duration">Duration</option>
            </select>
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">UI Display Scale</span>
            <select
              value={uiPreferences.uiScale}
              onChange={(e) =>
                updateUIPreferences({ uiScale: e.target.value as typeof uiPreferences.uiScale })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1 text-zinc-100"
            >
              <option value="auto">Auto</option>
              <option value="compact">Compact (93%)</option>
              <option value="comfortable">Comfortable (106%)</option>
            </select>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'lang') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Language and Spelling</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Interface Locale</span>
            <select
              value={uiPreferences.language}
              onChange={(e) =>
                updateUIPreferences({ language: e.target.value as typeof uiPreferences.language })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="English">English</option>
              <option value="Bengali">বাংলা (Bengali)</option>
              <option value="Banglish">Banglish + English</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Script Spellcheck Dictionary</span>
            <select
              value={uiPreferences.spellingDictionary}
              onChange={(e) =>
                updateUIPreferences({
                  spellingDictionary: e.target.value as typeof uiPreferences.spellingDictionary,
                })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="en-US">English (United States)</option>
              <option value="en-GB">English (United Kingdom)</option>
              <option value="bn-BD">Bengali (Bangladesh)</option>
            </select>
          </div>
          <label className="flex items-center gap-2.5 text-zinc-200 pl-2 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.autoSpellCheck}
              onChange={(e) => updateUIPreferences({ autoSpellCheck: e.target.checked })}
              className="resolve-check"
            />
            <span>Enable real-time spellchecking inside Idea, Script &amp; Prompt editors</span>
          </label>
        </div>
      </div>
    );
  }

  if (section === 'save') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Project Save and Load</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.liveSave}
              onChange={(e) => updateUIPreferences({ liveSave: e.target.checked })}
              className="resolve-check"
            />
            <span>Live Save (persist edits continuously to Local Storage &amp; IndexedDB)</span>
          </label>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.reloadLastProjectOnStartup}
              onChange={(e) => updateUIPreferences({ reloadLastProjectOnStartup: e.target.checked })}
              className="resolve-check"
            />
            <span>Automatically reload last active project on studio launch</span>
          </label>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-5 text-right text-zinc-400">Story &amp; State Revisions Kept</span>
            <div className="col-span-6 flex items-center gap-3">
              <input
                type="range"
                min={3}
                max={30}
                value={uiPreferences.backupRevisionsLimit}
                onChange={(e) => updateUIPreferences({ backupRevisionsLimit: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="w-12 font-mono text-zinc-200">{uiPreferences.backupRevisionsLimit} max</span>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <button
              onClick={() => {
                retrySaveProject();
                setCacheNotice(`Saved "${project.title}" snapshot.`);
              }}
              className="btn-studio btn-primary px-4 py-1.5 text-[11px]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Force Save Project Now
            </button>
          </div>
          {cacheNotice && <p className="text-[11px] text-[#22C55E]">{cacheNotice}</p>}
        </div>
      </div>
    );
  }

  if (section === 'cache') {
    const runCacheClean = async () => {
      const refs = new Set<string>();
      for (const p of projects) {
        for (const c of p.characters) if (c.referenceMediaId) refs.add(c.referenceMediaId);
        for (const s of p.scenes) {
          if (s.startFrame.mediaId) refs.add(s.startFrame.mediaId);
          if (s.endFrame.mediaId) refs.add(s.endFrame.mediaId);
          if (s.videoMediaId) refs.add(s.videoMediaId);
        }
        for (const a of p.audioClips) if (a.audioMediaId) refs.add(a.audioMediaId);
      }
      const res = await purgeUnusedMedia(refs);
      clearMediaObjectUrlCache();
      setCacheStats(await getMediaStorageStats());
      setCacheNotice(`Cleared ObjectURL cache + removed ${res.deletedCount} orphaned media blob(s).`);
    };

    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Cache Management</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Render Cache Mode</span>
            <select
              value={uiPreferences.renderCacheMode}
              onChange={(e) =>
                updateUIPreferences({ renderCacheMode: e.target.value as 'none' | 'smart' | 'user' })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="none">None</option>
              <option value="smart">Smart (Automatic Pre-render)</option>
              <option value="user">User Controlled</option>
            </select>
          </div>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.backgroundCacheRender}
              onChange={(e) => updateUIPreferences({ backgroundCacheRender: e.target.checked })}
              className="resolve-check"
            />
            <span>Pre-warm thumbnail ObjectURLs when idle</span>
          </label>
          <div className="p-3 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between text-[11px]">
            <span className="text-zinc-300">
              Active IndexedDB Vault: <strong>{cacheStats.count}</strong> items ({formatBytes(cacheStats.totalBytes)})
            </span>
            <button onClick={runCacheClean} className="btn-studio btn-secondary px-3 py-1 text-[11px]">
              <Trash2 className="w-3 h-3" /> Purge Cache
            </button>
          </div>
          {cacheNotice && <p className="text-[11px] text-[#22C55E]">{cacheNotice}</p>}
        </div>
      </div>
    );
  }

  if (section === 'editing') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Editing Defaults</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-5 text-right text-zinc-400">Standard New Scene Duration</span>
            <div className="col-span-6 flex items-center gap-3">
              <input
                type="range"
                min={2}
                max={15}
                value={uiPreferences.defaultSceneDurationSec}
                onChange={(e) => updateUIPreferences({ defaultSceneDurationSec: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="w-10 font-mono text-zinc-200">{uiPreferences.defaultSceneDurationSec}s</span>
            </div>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-5 text-right text-zinc-400">Standard Transition</span>
            <select
              value={uiPreferences.defaultTransition}
              onChange={(e) =>
                updateUIPreferences({
                  defaultTransition: e.target.value as typeof uiPreferences.defaultTransition,
                })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="crossfade">Cross Dissolve</option>
              <option value="cut">Hard Cut</option>
              <option value="whip-pan">Whip Pan</option>
              <option value="fade-black">Dip to Black</option>
            </select>
          </div>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.rippleEditDefault}
              onChange={(e) => updateUIPreferences({ rippleEditDefault: e.target.checked })}
              className="resolve-check"
            />
            <span>Enable Ripple Trim by default on V1 timeline edits</span>
          </label>
        </div>
      </div>
    );
  }

  if (section === 'color') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Color Science &amp; Wheel Preferences</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Color Science</span>
            <select
              value={uiPreferences.colorScience}
              onChange={(e) =>
                updateUIPreferences({ colorScience: e.target.value as typeof uiPreferences.colorScience })
              }
              className="col-span-6 studio-input rounded px-2.5 py-1.5"
            >
              <option value="DaVinci YRGB">DaVinci YRGB</option>
              <option value="DaVinci YRGB Color Managed">DaVinci YRGB Color Managed</option>
              <option value="ACEScct">ACEScct</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Timeline Color Space</span>
            <select
              value={uiPreferences.timelineColorSpace}
              onChange={(e) =>
                updateUIPreferences({
                  timelineColorSpace: e.target.value as typeof uiPreferences.timelineColorSpace,
                })
              }
              className="col-span-5 studio-input rounded px-2.5 py-1.5"
            >
              <option value="Rec.709">Rec.709 (Gamma 2.4)</option>
              <option value="sRGB">sRGB (Web Delivery)</option>
              <option value="DCI-P3">DCI-P3 Cinema</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Color Wheel Sensitivity</span>
            <div className="col-span-6 flex items-center gap-3">
              <input
                type="range"
                min={25}
                max={250}
                value={Math.round(uiPreferences.colorWheelSensitivity * 100)}
                onChange={(e) =>
                  updateUIPreferences({ colorWheelSensitivity: Number(e.target.value) / 100 })
                }
                className="flex-1"
              />
              <span className="w-12 font-mono text-zinc-200">{uiPreferences.colorWheelSensitivity.toFixed(2)}x</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'fairlight') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Fairlight Audio Defaults</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Default Track Format</span>
            <select
              value={uiPreferences.defaultAudioFormat}
              onChange={(e) =>
                updateUIPreferences({
                  defaultAudioFormat: e.target.value as typeof uiPreferences.defaultAudioFormat,
                })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value="stereo">2.0 Stereo</option>
              <option value="mono">Mono Dialogue</option>
              <option value="5.1">5.1 Surround</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Reference Loudness Target</span>
            <select
              value={uiPreferences.defaultLoudnessLufs}
              onChange={(e) =>
                updateUIPreferences({ defaultLoudnessLufs: Number(e.target.value) as -14 | -16 | -23 })
              }
              className="col-span-4 studio-input rounded px-2.5 py-1.5"
            >
              <option value={-14}>-14 LUFS (YouTube / Reels)</option>
              <option value={-16}>-16 LUFS (Apple / Podcast)</option>
              <option value={-23}>-23 LUFS (EBU R128 Broadcast)</option>
            </select>
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Default Crossfade</span>
            <div className="col-span-6 flex items-center gap-3">
              <input
                type="range"
                min={10}
                max={250}
                value={uiPreferences.defaultCrossfadeMs}
                onChange={(e) => updateUIPreferences({ defaultCrossfadeMs: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="w-12 font-mono text-zinc-200">{uiPreferences.defaultCrossfadeMs}ms</span>
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.autoDuckMusicOnVo}
              onChange={(e) => updateUIPreferences({ autoDuckMusicOnVo: e.target.checked })}
              className="resolve-check"
            />
            <span>Automatically duck music bed underneath Voiceover clips</span>
          </label>
        </div>
      </div>
    );
  }

  if (section === 'playback') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Playback Settings</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-2.5">
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.showAllFramesScrub}
              onChange={(e) => updateUIPreferences({ showAllFramesScrub: e.target.checked })}
              className="resolve-check"
            />
            <span>Show all video frames during live timeline scrubbing</span>
          </label>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.audioScrubbing}
              onChange={(e) => updateUIPreferences({ audioScrubbing: e.target.checked })}
              className="resolve-check"
            />
            <span>Enable Audio Scrubbing while dragging playhead</span>
          </label>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.stopOnDroppedFrame}
              onChange={(e) => updateUIPreferences({ stopOnDroppedFrame: e.target.checked })}
              className="resolve-check"
            />
            <span>Stop playback when a dropped frame is detected</span>
          </label>
        </div>
      </div>
    );
  }

  if (section === 'usr_panels') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">User Control Panel Mapping</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-2.5">
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.mouseWheelZoomsTimeline}
              onChange={(e) => updateUIPreferences({ mouseWheelZoomsTimeline: e.target.checked })}
              className="resolve-check"
            />
            <span>Mouse wheel zooms Edit timeline directly (Shift + Wheel scrolls horizontally)</span>
          </label>
          <label className="flex items-center gap-2.5 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={uiPreferences.twoDTimelineScrolling}
              onChange={(e) => updateUIPreferences({ twoDTimelineScrolling: e.target.checked })}
              className="resolve-check"
            />
            <span>Enable 2D timeline trackpad scrolling</span>
          </label>
        </div>
      </div>
    );
  }

  if (section === 'metadata') {
    return (
      <div className="space-y-3">
        <div className="font-semibold text-zinc-200">Project Slate &amp; Export Metadata Defaults</div>
        <div className="p-4 rounded-2xl lg-glass-soft space-y-3">
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Director / Author</span>
            <input
              value={uiPreferences.metadataAuthor}
              onChange={(e) => updateUIPreferences({ metadataAuthor: e.target.value })}
              placeholder="Your Name / Studio"
              className="col-span-7 studio-input rounded px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Copyright Slate</span>
            <input
              value={uiPreferences.metadataCopyright}
              onChange={(e) => updateUIPreferences({ metadataCopyright: e.target.value })}
              placeholder="© 2026 Studio Production"
              className="col-span-7 studio-input rounded px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-12 items-center gap-3">
            <span className="col-span-4 text-right text-zinc-400">Default Camera / Lens Profile</span>
            <input
              value={uiPreferences.metadataCameraPreset}
              onChange={(e) => updateUIPreferences({ metadataCameraPreset: e.target.value })}
              className="col-span-7 studio-input rounded px-2.5 py-1.5"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {(['All', 'Global', 'Edit', 'Color', 'Fairlight', 'Deliver'] as const).map((pg) => (
          <button
            key={pg}
            onClick={() => onChangeShortcutPage(pg)}
            className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
              shortcutPage === pg ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            {pg}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-zinc-500">Synced with DaVinci Resolve Keys</span>
      </div>

      <div className="rounded-xl border border-white/10 overflow-hidden">
        <table className="w-full text-left text-[11px]">
          <thead className="bg-black/45 text-zinc-400 border-b border-white/10">
            <tr>
              <th className="p-2 w-20">Page</th>
              <th className="p-2 w-52">Shortcut</th>
              <th className="p-2">DaVinci Resolve / Creator X Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] bg-black/25">
            {RESOLVE_SHORTCUTS.filter(
              (s) =>
                (shortcutPage === 'All' || s.page === shortcutPage) &&
                `${s.page} ${s.key} ${s.action} ${s.resolveId}`
                  .toLowerCase()
                  .includes(search.toLowerCase())
            ).map((s) => (
              <tr key={`${s.page}_${s.key}`} className="hover:bg-white/[0.03]">
                <td className="p-2">
                  <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-[9px] font-mono text-zinc-200">
                    {s.page}
                  </span>
                </td>
                <td className="p-2 font-mono text-[#FCA5A5] font-semibold">{s.key}</td>
                <td className="p-2 text-zinc-200">{s.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
