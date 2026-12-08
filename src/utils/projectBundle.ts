import { evaluateAllStages, migrateProjectToV42Pipeline } from '../services/approvalEngine';
import { loadMediaBlob, saveMediaBlob } from './mediaDb';
import { buildZipBlob, buildZipBytes, computeCrc32, extractZipEntries, type ZipInputEntry } from './zipArchive';
import type { AgentRunLog, SceneItem, StudioProject } from '../types/studio';

export interface OrganizedProjectBundle {
  format: 'creator-x-studio-bundle';
  schemaVersion: '3.2' | '4.0';
  exportedAt: string;
  manifest: {
    projectId: string;
    title: string;
    genre: string;
    aspectRatio: StudioProject['aspectRatio'];
    fps: StudioProject['fps'];
    sceneCount: number;
    characterCount: number;
    audioClipCount: number;
    approvedStages: string[];
  };
  folders: {
    '01_brainstorm': {
      logline: string;
      ideaNotes: string;
      storyScript: string;
      creativeBrief?: StudioProject['creativeBrief'];
      storyVersions: NonNullable<StudioProject['storyVersions']>;
    };
    '02_storyboard_and_media': {
      scenes: StudioProject['scenes'];
    };
    '03_characters': {
      characters: StudioProject['characters'];
    };
    '04_audio_and_voice': {
      audioClips: StudioProject['audioClips'];
    };
    '05_post_production': {
      colorGrade: StudioProject['colorGrade'];
      colorStills: NonNullable<StudioProject['colorStills']>;
      overlayClips: NonNullable<StudioProject['overlayClips']>;
      subtitles: NonNullable<StudioProject['subtitles']>;
      markers: NonNullable<StudioProject['markers']>;
    };
  };
  stageApprovals: NonNullable<StudioProject['stageApprovals']>;
  project: StudioProject;
}

export interface CxStudioMediaManifestEntry {
  mediaId: string;
  archivePath: string;
  mimeType: string;
  byteLength: number;
  crc32: number;
}

export interface CxStudioManifest {
  format: 'creator-x-studio-package';
  schemaVersion: '4.0';
  exportedAt: string;
  projectId: string;
  title: string;
  mediaFiles: CxStudioMediaManifestEntry[];
  excludedCredentials: true;
}

export type MediaBinaryLoader = (mediaId: string) => Promise<{ bytes: Uint8Array; mimeType: string } | null>;
export type MediaBinarySaver = (
  preferredId: string,
  bytes: Uint8Array,
  mimeType: string,
  filename: string
) => Promise<{ mediaId: string; url: string }>;

function stripSecretsAndVolatileUrls(proj: StudioProject): StudioProject {
  const cleanUrl = (u?: string) => (u && !u.startsWith('blob:') && !u.startsWith('data:') ? u : undefined);
  return {
    ...proj,
    // Strip transient blob:/data: preview URLs; binary payloads travel inside folders with mediaId mapping
    ideaReferenceAttachments: proj.ideaReferenceAttachments?.map((att) => ({
      ...att,
      url: cleanUrl(att.url),
    })),
    sceneAppearances: proj.sceneAppearances?.map((app) => ({
      ...app,
      previewUrl: cleanUrl(app.previewUrl),
    })),
    characters: proj.characters.map((c) => ({
      ...c,
      referenceImageUrl: cleanUrl(c.referenceImageUrl),
      upscaledImageUrl: cleanUrl(c.upscaledImageUrl),
      turnaround: c.turnaround
        ? {
            ...c.turnaround,
            fullBody: cleanUrl(c.turnaround.fullBody),
            front: cleanUrl(c.turnaround.front),
            side: cleanUrl(c.turnaround.side),
            threeQuarter: cleanUrl(c.turnaround.threeQuarter),
            expressions: cleanUrl(c.turnaround.expressions),
          }
        : undefined,
      referenceVersions: c.referenceVersions?.map((rv) => ({
        ...rv,
        url: cleanUrl(rv.url),
      })),
      outfitVariants: c.outfitVariants?.map((ov) => ({
        ...ov,
        imageUrl: cleanUrl(ov.imageUrl),
      })),
    })),
    scenes: proj.scenes.map((s) => ({
      ...s,
      environmentRefUrl: cleanUrl(s.environmentRefUrl),
      startFrame: {
        ...s.startFrame,
        imageUrl: cleanUrl(s.startFrame.imageUrl),
        upscaledUrl: cleanUrl(s.startFrame.upscaledUrl),
      },
      endFrame: {
        ...s.endFrame,
        imageUrl: cleanUrl(s.endFrame.imageUrl),
        upscaledUrl: cleanUrl(s.endFrame.upscaledUrl),
      },
      frameVersions: s.frameVersions?.map((fv) => ({ ...fv, url: cleanUrl(fv.url) || '' })),
      videoUrl: cleanUrl(s.videoUrl),
      videoVersions: s.videoVersions?.map((vv) => ({
        ...vv,
        url: cleanUrl(vv.url),
        sourceStartUrl: cleanUrl(vv.sourceStartUrl),
        sourceEndUrl: cleanUrl(vv.sourceEndUrl),
      })),
    })),
    colorStills: (proj.colorStills ?? []).map((st) => ({
      ...st,
      previewUrl: cleanUrl(st.previewUrl),
    })),
    audioClips: proj.audioClips.map((a) => ({
      ...a,
      audioUrl: cleanUrl(a.audioUrl),
      versions: a.versions?.map((v) => ({ ...v, url: cleanUrl(v.url) })),
    })),
    mediaLibrary: (proj.mediaLibrary ?? []).map((m) => ({
      ...m,
      url: cleanUrl(m.url) || '',
    })),
    exportHistory: (proj.exportHistory ?? []).map((ex) => ({
      ...ex,
      url: ex.url ? cleanUrl(ex.url) || undefined : undefined,
    })),
  };
}

function extFromMime(mime: string, fallback = 'bin'): string {
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  return fallback;
}

function padSceneNum(n: number): string {
  return String(Math.max(1, n)).padStart(3, '0');
}

function safeSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
}

async function defaultBrowserMediaLoader(mediaId: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  try {
    const blob = await loadMediaBlob(mediaId);
    if (!blob) return null;
    const buf = await blob.arrayBuffer();
    return { bytes: new Uint8Array(buf), mimeType: blob.type || 'application/octet-stream' };
  } catch {
    return null;
  }
}

async function defaultBrowserMediaSaver(
  _preferredId: string,
  bytes: Uint8Array,
  mimeType: string,
  filename: string
): Promise<{ mediaId: string; url: string }> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const { mediaId, objectUrl } = await saveMediaBlob(blob, filename);
  return { mediaId, url: objectUrl };
}

/**
 * Builds all 8 structured production folders + binary media entries for `.cxstudio` packaging.
 */
export async function assembleCxStudioEntries(
  project: StudioProject,
  mediaLoader: MediaBinaryLoader = defaultBrowserMediaLoader,
  agentLogs: AgentRunLog[] = []
): Promise<ZipInputEntry[]> {
  const root = 'CreatorX_Project';
  const cleanProject = stripSecretsAndVolatileUrls(project);
  const entries: ZipInputEntry[] = [];
  const mediaManifest: CxStudioMediaManifestEntry[] = [];
  const seenMediaIds = new Set<string>();

  const attachBinary = async (
    mediaId: string | undefined,
    archiveBasePath: string,
    fallbackExt: string
  ) => {
    if (!mediaId || seenMediaIds.has(mediaId)) return;
    const loaded = await mediaLoader(mediaId);
    if (!loaded) return;
    seenMediaIds.add(mediaId);
    const ext = extFromMime(loaded.mimeType, fallbackExt);
    const archivePath = `${root}/${archiveBasePath}.${ext}`;
    entries.push({ path: archivePath, data: loaded.bytes });
    mediaManifest.push({
      mediaId,
      archivePath,
      mimeType: loaded.mimeType,
      byteLength: loaded.bytes.length,
      crc32: computeCrc32(loaded.bytes),
    });
  };

  // 01_BRAINSTORM
  entries.push(
    { path: `${root}/01_BRAINSTORM/ideas/idea_notes.txt`, data: project.ideaNotes || '' },
    {
      path: `${root}/01_BRAINSTORM/creative_brief/brief.json`,
      data: JSON.stringify(
        {
          title: project.title,
          genre: project.genre,
          aspectRatio: project.aspectRatio,
          fps: project.fps,
          creativeBrief: project.creativeBrief ?? null,
          conceptVariations: project.conceptVariations ?? [],
        },
        null,
        2
      ),
    },
    { path: `${root}/01_BRAINSTORM/story/logline.txt`, data: project.logline || '' },
    { path: `${root}/01_BRAINSTORM/screenplay/script.txt`, data: project.storyScript || '' },
    {
      path: `${root}/01_BRAINSTORM/scene_outline/outline.json`,
      data: JSON.stringify(
        project.scenes.map((s) => ({
          order: s.order,
          id: s.id,
          title: s.title,
          durationSec: s.durationSec,
          description: s.description,
        })),
        null,
        2
      ),
    },
    {
      path: `${root}/01_BRAINSTORM/versions/story_versions.json`,
      data: JSON.stringify(project.storyVersions ?? [], null, 2),
    }
  );

  // 02_STORYBOARD
  entries.push(
    { path: `${root}/02_STORYBOARD/scenes/scenes.json`, data: JSON.stringify(cleanProject.scenes, null, 2) },
    {
      path: `${root}/02_STORYBOARD/shot_lists/shot_list.json`,
      data: JSON.stringify(
        project.scenes.map((s) => ({
          order: s.order,
          title: s.title,
          shotType: s.shotType,
          cameraAngle: s.cameraAngle,
          cameraMove: s.cameraMove,
          lensComposition: s.lensComposition,
          lighting: s.lighting,
          atmosphere: s.atmosphere,
          durationSec: s.durationSec,
        })),
        null,
        2
      ),
    },
    {
      path: `${root}/02_STORYBOARD/continuity/continuity_notes.json`,
      data: JSON.stringify(
        project.scenes.map((s) => ({
          sceneId: s.id,
          transition: s.transition,
          characterIds: s.characterIds,
          continuityNotes: s.continuityNotes ?? '',
        })),
        null,
        2
      ),
    }
  );

  // 03_CHARACTERS (+ binary portrait, full-body, turnaround, version & outfit PNGs)
  entries.push({
    path: `${root}/03_CHARACTERS/character_bibles/characters.json`,
    data: JSON.stringify(cleanProject.characters, null, 2),
  });
  for (const att of project.ideaReferenceAttachments ?? []) {
    await attachBinary(att.mediaId, `01_BRAINSTORM/attachments/${safeSlug(att.name)}`, 'png');
  }
  for (const app of project.sceneAppearances ?? []) {
    await attachBinary(app.previewMediaId, `03_CHARACTERS/scene_appearances/${app.sceneId}_${app.characterId}`, 'png');
  }
  for (const c of project.characters) {
    const slug = safeSlug(c.name || c.id);
    await attachBinary(c.referenceMediaId, `03_CHARACTERS/references/${slug}_main`, 'png');
    await attachBinary(c.upscaledMediaId, `03_CHARACTERS/references/${slug}_upscaled`, 'png');
    await attachBinary(c.turnaround?.fullBodyMediaId, `03_CHARACTERS/turnaround_sheets/${slug}_fullbody`, 'png');
    await attachBinary(c.turnaround?.frontMediaId, `03_CHARACTERS/turnaround_sheets/${slug}_front`, 'png');
    await attachBinary(c.turnaround?.sideMediaId, `03_CHARACTERS/turnaround_sheets/${slug}_side`, 'png');
    await attachBinary(c.turnaround?.threeQuarterMediaId, `03_CHARACTERS/turnaround_sheets/${slug}_3quarter`, 'png');
    await attachBinary(c.turnaround?.backMediaId, `03_CHARACTERS/turnaround_sheets/${slug}_back`, 'png');
    await attachBinary(c.turnaround?.expressionsMediaId, `03_CHARACTERS/turnaround_sheets/${slug}_expressions`, 'png');
    for (const rv of c.referenceVersions ?? []) {
      await attachBinary(rv.mediaId, `03_CHARACTERS/versions/${slug}_${rv.slot}_${rv.id}`, 'png');
    }
    for (const ov of c.outfitVariants ?? []) {
      await attachBinary(ov.mediaId, `03_CHARACTERS/outfits/${slug}_${safeSlug(ov.name || ov.id)}`, 'png');
    }
  }

  // 04_IMAGES (+ binary scene frames, env/angle plates & frame versions)
  for (const s of project.scenes) {
    const scFolder = `04_IMAGES/scene_${padSceneNum(s.order)}`;
    await attachBinary(s.environmentRefMediaId, `${scFolder}/environment/env_angle`, 'png');
    await attachBinary(s.startFrame.mediaId, `${scFolder}/start_frame/start`, 'png');
    await attachBinary(s.startFrame.upscaledMediaId, `${scFolder}/start_frame/start_upscaled`, 'png');
    await attachBinary(s.endFrame.mediaId, `${scFolder}/end_frame/end`, 'png');
    await attachBinary(s.endFrame.upscaledMediaId, `${scFolder}/end_frame/end_upscaled`, 'png');
    for (let i = 0; i < (s.frameVersions?.length ?? 0); i += 1) {
      const fv = s.frameVersions![i];
      await attachBinary(fv.mediaId, `${scFolder}/versions/${fv.slot}_v${i + 1}_${fv.id}`, 'png');
    }
  }

  // 05_VIDEO_AND_SOUND (+ binary video clips, video versions, VO, music, SFX)
  for (const s of project.scenes) {
    const scName = `scene_${padSceneNum(s.order)}`;
    await attachBinary(s.videoMediaId, `05_VIDEO_AND_SOUND/video/${scName}/active_clip`, 'webm');
    for (let i = 0; i < (s.videoVersions?.length ?? 0); i += 1) {
      const vv = s.videoVersions![i];
      await attachBinary(vv.mediaId, `05_VIDEO_AND_SOUND/versions/video_${scName}_v${i + 1}_${vv.id}`, 'webm');
    }
  }
  for (const a of project.audioClips) {
    const folder =
      a.type === 'voiceover'
        ? '05_VIDEO_AND_SOUND/voiceover'
        : a.type === 'music'
          ? '05_VIDEO_AND_SOUND/music'
          : '05_VIDEO_AND_SOUND/sound_effects';
    const slug = safeSlug(a.name || a.id);
    await attachBinary(a.audioMediaId, `${folder}/${slug}_${a.id}`, 'wav');
    for (let i = 0; i < (a.versions?.length ?? 0); i += 1) {
      const av = a.versions![i];
      await attachBinary(av.mediaId, `05_VIDEO_AND_SOUND/versions/audio_${slug}_v${i + 1}_${av.id}`, 'wav');
    }
  }

  // Global Media Library extras
  for (const m of project.mediaLibrary ?? []) {
    await attachBinary(m.mediaId, `05_VIDEO_AND_SOUND/versions/pool_${safeSlug(m.name)}_${m.id}`, 'bin');
  }
  for (const st of project.colorStills ?? []) {
    await attachBinary(st.previewMediaId, `06_POST_PRODUCTION/color/still_${safeSlug(st.name)}_${st.id}`, 'png');
  }

  // 06_POST_PRODUCTION
  entries.push(
    {
      path: `${root}/06_POST_PRODUCTION/timeline/markers_overlays.json`,
      data: JSON.stringify(
        {
          markers: cleanProject.markers ?? [],
          overlayClips: cleanProject.overlayClips ?? [],
          trackStates: cleanProject.trackStates ?? {},
          markInSec: cleanProject.markInSec ?? null,
          markOutSec: cleanProject.markOutSec ?? null,
        },
        null,
        2
      ),
    },
    {
      path: `${root}/06_POST_PRODUCTION/audio/clips.json`,
      data: JSON.stringify(cleanProject.audioClips, null, 2),
    },
    {
      path: `${root}/06_POST_PRODUCTION/color/grade.json`,
      data: JSON.stringify(
        {
          colorGrade: cleanProject.colorGrade,
          colorStills: cleanProject.colorStills ?? [],
          customLuts: cleanProject.customLuts ?? [],
        },
        null,
        2
      ),
    },
    {
      path: `${root}/06_POST_PRODUCTION/subtitles/subtitles.json`,
      data: JSON.stringify(
        {
          subtitles: cleanProject.subtitles ?? [],
          subtitleStyle: cleanProject.subtitleStyle ?? null,
        },
        null,
        2
      ),
    }
  );

  // 07_DELIVERY (+ binary exported masters)
  for (const ex of project.exportHistory ?? []) {
    await attachBinary(
      ex.mediaId,
      `07_DELIVERY/exports/${safeSlug(ex.fileName || ex.id)}_${ex.id}`,
      ex.format?.toLowerCase() || 'webm'
    );
  }
  entries.push({
    path: `${root}/07_DELIVERY/exports/export_meta.json`,
    data: JSON.stringify(
      {
        title: project.title,
        aspectRatio: project.aspectRatio,
        fps: project.fps,
        timelineResolution: project.timelineResolution ?? '1920x1080',
        renderQueue: cleanProject.renderQueue ?? [],
        customExportPresets: cleanProject.customExportPresets ?? [],
        exportHistory: cleanProject.exportHistory ?? [],
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    ),
  });

  // 08_PROJECT_HISTORY
  const { reports, allWarnings } = evaluateAllStages(project);
  entries.push(
    {
      path: `${root}/08_PROJECT_HISTORY/approvals/stage_approvals.json`,
      data: JSON.stringify(
        {
          stageApprovals: project.stageApprovals ?? {},
          optionalSkips: project.optionalSkips ?? {},
        },
        null,
        2
      ),
    },
    {
      path: `${root}/08_PROJECT_HISTORY/generation_logs/agent_and_solver_logs.json`,
      data: JSON.stringify(
        {
          agentRunLogs: agentLogs,
          problemSolverLogs: project.problemSolverLogs ?? [],
        },
        null,
        2
      ),
    },
    {
      path: `${root}/08_PROJECT_HISTORY/prompts/prompts.json`,
      data: JSON.stringify(
        {
          characters: project.characters.map((c) => ({ id: c.id, name: c.name, visualPrompt: c.visualPrompt })),
          scenes: project.scenes.map((s) => ({
            id: s.id,
            title: s.title,
            visualPrompt: s.visualPrompt,
            startPrompt: s.startFrame.prompt,
            endPrompt: s.endFrame.prompt,
          })),
        },
        null,
        2
      ),
    },
    {
      path: `${root}/08_PROJECT_HISTORY/quality_reports/validation_report.json`,
      data: JSON.stringify({ reports, allWarnings }, null, 2),
    }
  );

  // Root manifest.json & project.json (ALWAYS exclude credentials)
  const manifest: CxStudioManifest = {
    format: 'creator-x-studio-package',
    schemaVersion: '4.0',
    exportedAt: new Date().toISOString(),
    projectId: project.id,
    title: project.title,
    mediaFiles: mediaManifest,
    excludedCredentials: true,
  };

  entries.unshift(
    { path: `${root}/manifest.json`, data: JSON.stringify(manifest, null, 2) },
    { path: `${root}/project.json`, data: JSON.stringify(cleanProject, null, 2) }
  );

  return entries;
}

/**
 * Exports a portable native binary `.cxstudio` ZIP archive (browser download).
 */
export async function exportNativeCxStudioPackage(
  project: StudioProject,
  agentLogs: AgentRunLog[] = []
): Promise<{ mediaCount: number; filename: string }> {
  const entries = await assembleCxStudioEntries(project, defaultBrowserMediaLoader, agentLogs);
  const blob = buildZipBlob(entries);
  const url = URL.createObjectURL(blob);
  const safeName = project.title.replace(/[^a-z0-9-_]+/gi, '_').replace(/^_+|_+$/g, '') || 'project';
  const filename = `${safeName}.cxstudio`;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  const mediaCount = entries.filter((e) => !e.path.endsWith('.json') && !e.path.endsWith('.txt')).length;
  return { mediaCount, filename };
}

/**
 * Builds `.cxstudio` raw bytes cleanly (useful for Node automated QA tests).
 */
export async function buildCxStudioPackageBytes(
  project: StudioProject,
  mediaLoader?: MediaBinaryLoader
): Promise<Uint8Array> {
  const entries = await assembleCxStudioEntries(project, mediaLoader);
  return buildZipBytes(entries);
}

/**
 * Unpacks, validates, migrates, and re-links binary media inside `.cxstudio` ZIP bytes.
 */
export async function unpackCxStudioArchive(
  zipBytes: Uint8Array,
  mediaSaver: MediaBinarySaver = defaultBrowserMediaSaver,
  existingProjectIds: string[] = []
): Promise<{ ok: true; project: StudioProject; restoredMediaCount: number; warnings: string[] } | { ok: false; error: string }> {
  try {
    const entries = await extractZipEntries(zipBytes);
    const byPath = new Map(entries.map((e) => [e.path, e]));

    const manifestEntry =
      byPath.get('CreatorX_Project/manifest.json') ??
      entries.find((e) => e.path.endsWith('/manifest.json') || e.path === 'manifest.json');
    const projectEntry =
      byPath.get('CreatorX_Project/project.json') ??
      entries.find((e) => e.path.endsWith('/project.json') || e.path === 'project.json');

    if (!projectEntry) {
      return { ok: false, error: 'Archive missing CreatorX_Project/project.json.' };
    }

    const rawProjectJson = new TextDecoder().decode(projectEntry.data);
    const parsedCheck = parseAndValidateProjectBundle(rawProjectJson);
    if (!parsedCheck.ok) {
      return parsedCheck;
    }

    let manifest: Partial<CxStudioManifest> | null = null;
    if (manifestEntry) {
      manifest = JSON.parse(new TextDecoder().decode(manifestEntry.data)) as Partial<CxStudioManifest>;
      if (manifest.format && manifest.format !== 'creator-x-studio-package') {
        return { ok: false, error: `Unsupported package format "${manifest.format}".` };
      }
    }

    const warnings: string[] = [];
    const idRemap = new Map<string, { mediaId: string; url: string }>();

    for (const mf of manifest?.mediaFiles ?? []) {
      const binEntry = byPath.get(mf.archivePath);
      if (!binEntry) {
        warnings.push(`Missing referenced binary asset "${mf.archivePath}" (${mf.mediaId}).`);
        continue;
      }
      if (mf.crc32 && binEntry.crc32 !== mf.crc32) {
        return { ok: false, error: `Checksum mismatch on "${mf.archivePath}". Package may be corrupt.` };
      }
      const saved = await mediaSaver(
        mf.mediaId,
        binEntry.data,
        mf.mimeType || 'application/octet-stream',
        mf.archivePath.split('/').pop() || mf.mediaId
      );
      idRemap.set(mf.mediaId, saved);
    }

    const remapId = (oldId?: string) => (oldId ? idRemap.get(oldId)?.mediaId ?? oldId : undefined);
    const remapUrl = (oldId?: string, prevUrl?: string) => (oldId && idRemap.get(oldId)?.url) || prevUrl;

    const proj = parsedCheck.project;
    // Duplicate project ID protection if importing alongside existing projects
    const finalId = existingProjectIds.includes(proj.id)
      ? `proj_imp_${Math.random().toString(36).slice(2, 9)}`
      : proj.id;

    const relinked: StudioProject = {
      ...proj,
      id: finalId,
      ideaReferenceAttachments: proj.ideaReferenceAttachments?.map((att) => ({
        ...att,
        mediaId: remapId(att.mediaId),
        url: remapUrl(att.mediaId, att.url),
      })),
      sceneAppearances: proj.sceneAppearances?.map((app) => ({
        ...app,
        previewMediaId: remapId(app.previewMediaId),
        previewUrl: remapUrl(app.previewMediaId, app.previewUrl),
      })),
      characters: proj.characters.map((c) => ({
        ...c,
        referenceMediaId: remapId(c.referenceMediaId),
        referenceImageUrl: remapUrl(c.referenceMediaId, c.referenceImageUrl),
        upscaledMediaId: remapId(c.upscaledMediaId),
        upscaledImageUrl: remapUrl(c.upscaledMediaId, c.upscaledImageUrl),
        turnaround: c.turnaround
          ? {
              ...c.turnaround,
              fullBodyMediaId: remapId(c.turnaround.fullBodyMediaId),
              fullBody: remapUrl(c.turnaround.fullBodyMediaId, c.turnaround.fullBody),
              frontMediaId: remapId(c.turnaround.frontMediaId),
              front: remapUrl(c.turnaround.frontMediaId, c.turnaround.front),
              sideMediaId: remapId(c.turnaround.sideMediaId),
              side: remapUrl(c.turnaround.sideMediaId, c.turnaround.side),
              threeQuarterMediaId: remapId(c.turnaround.threeQuarterMediaId),
              threeQuarter: remapUrl(c.turnaround.threeQuarterMediaId, c.turnaround.threeQuarter),
              backMediaId: remapId(c.turnaround.backMediaId),
              back: remapUrl(c.turnaround.backMediaId, c.turnaround.back),
              expressionsMediaId: remapId(c.turnaround.expressionsMediaId),
              expressions: remapUrl(c.turnaround.expressionsMediaId, c.turnaround.expressions),
            }
          : undefined,
        referenceVersions: c.referenceVersions?.map((rv) => ({
          ...rv,
          mediaId: remapId(rv.mediaId),
          url: remapUrl(rv.mediaId, rv.url),
        })),
        outfitVariants: c.outfitVariants?.map((ov) => ({
          ...ov,
          mediaId: remapId(ov.mediaId),
          imageUrl: remapUrl(ov.mediaId, ov.imageUrl),
        })),
      })),
      scenes: proj.scenes.map((s) => ({
        ...s,
        environmentRefMediaId: remapId(s.environmentRefMediaId),
        environmentRefUrl: remapUrl(s.environmentRefMediaId, s.environmentRefUrl),
        startFrame: {
          ...s.startFrame,
          mediaId: remapId(s.startFrame.mediaId),
          imageUrl: remapUrl(s.startFrame.mediaId, s.startFrame.imageUrl),
          upscaledMediaId: remapId(s.startFrame.upscaledMediaId),
          upscaledUrl: remapUrl(s.startFrame.upscaledMediaId, s.startFrame.upscaledUrl),
        },
        endFrame: {
          ...s.endFrame,
          mediaId: remapId(s.endFrame.mediaId),
          imageUrl: remapUrl(s.endFrame.mediaId, s.endFrame.imageUrl),
          upscaledMediaId: remapId(s.endFrame.upscaledMediaId),
          upscaledUrl: remapUrl(s.endFrame.upscaledMediaId, s.endFrame.upscaledUrl),
        },
        frameVersions: s.frameVersions?.map((fv) => ({
          ...fv,
          mediaId: remapId(fv.mediaId),
          url: remapUrl(fv.mediaId, fv.url) || fv.url,
        })),
        videoMediaId: remapId(s.videoMediaId),
        videoUrl: remapUrl(s.videoMediaId, s.videoUrl),
        videoVersions: s.videoVersions?.map((vv) => ({
          ...vv,
          mediaId: remapId(vv.mediaId),
          url: remapUrl(vv.mediaId, vv.url),
        })),
      })),
      colorStills: (proj.colorStills ?? []).map((st) => ({
        ...st,
        previewMediaId: remapId(st.previewMediaId),
        previewUrl: remapUrl(st.previewMediaId, st.previewUrl),
      })),
      audioClips: proj.audioClips.map((a) => ({
        ...a,
        audioMediaId: remapId(a.audioMediaId),
        audioUrl: remapUrl(a.audioMediaId, a.audioUrl),
        versions: a.versions?.map((v) => ({
          ...v,
          mediaId: remapId(v.mediaId),
          url: remapUrl(v.mediaId, v.url),
        })),
      })),
      mediaLibrary: (proj.mediaLibrary ?? []).map((m) => ({
        ...m,
        mediaId: remapId(m.mediaId),
        url: remapUrl(m.mediaId, m.url) || m.url,
      })),
      exportHistory: (proj.exportHistory ?? []).map((ex) => ({
        ...ex,
        mediaId: remapId(ex.mediaId),
        url: ex.mediaId ? remapUrl(ex.mediaId, ex.url) || ex.url : ex.url,
      })),
      updatedAt: new Date().toISOString(),
    };

    return {
      ok: true,
      project: relinked,
      restoredMediaCount: idRemap.size,
      warnings,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to extract .cxstudio package.',
    };
  }
}

/**
 * Legacy-compatible JSON bundle export (.cxproj.json).
 */
export function exportOrganizedProjectBundle(project: StudioProject): void {
  const approvedStages = Object.entries(project.stageApprovals ?? {})
    .filter(([, rec]) => rec?.approved)
    .map(([k]) => k);

  const bundle: OrganizedProjectBundle = {
    format: 'creator-x-studio-bundle',
    schemaVersion: '3.2',
    exportedAt: new Date().toISOString(),
    manifest: {
      projectId: project.id,
      title: project.title,
      genre: project.genre,
      aspectRatio: project.aspectRatio,
      fps: project.fps,
      sceneCount: project.scenes.length,
      characterCount: project.characters.length,
      audioClipCount: project.audioClips.length,
      approvedStages,
    },
    folders: {
      '01_brainstorm': {
        logline: project.logline,
        ideaNotes: project.ideaNotes,
        storyScript: project.storyScript,
        creativeBrief: project.creativeBrief,
        storyVersions: project.storyVersions ?? [],
      },
      '02_storyboard_and_media': { scenes: project.scenes },
      '03_characters': { characters: project.characters },
      '04_audio_and_voice': { audioClips: project.audioClips },
      '05_post_production': {
        colorGrade: project.colorGrade,
        colorStills: project.colorStills ?? [],
        overlayClips: project.overlayClips ?? [],
        subtitles: project.subtitles ?? [],
        markers: project.markers ?? [],
      },
    },
    stageApprovals: project.stageApprovals ?? {},
    project,
  };

  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = project.title.replace(/[^a-z0-9-_]+/gi, '_').replace(/^_+|_+$/g, '') || 'project';
  a.href = url;
  a.download = `${safeName}.cxproj.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Validates and migrates both legacy `.cxproj.json` bundles and `.cxstudio` packages.
 */
export function parseAndValidateProjectBundle(
  rawText: string
): { ok: true; project: StudioProject } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<OrganizedProjectBundle> & Partial<StudioProject>;
    const candidate =
      parsed.format === 'creator-x-studio-bundle' && parsed.project
        ? parsed.project
        : (parsed as Partial<StudioProject>);

    if (!candidate || typeof candidate !== 'object') {
      return { ok: false, error: 'Invalid JSON file format.' };
    }
    if (typeof candidate.title !== 'string' || !Array.isArray(candidate.scenes)) {
      return {
        ok: false,
        error: 'File is missing required Creator X Studio project fields (title, scenes).',
      };
    }

    // Backwards-compatible migration for legacy scene objects
    const migratedScenes: SceneItem[] = candidate.scenes.map((sc, idx) => ({
      ...sc,
      order: typeof sc.order === 'number' && sc.order > 0 ? sc.order : idx + 1,
      characterIds: Array.isArray(sc.characterIds) ? sc.characterIds : [],
      startFrame: sc.startFrame ?? { prompt: sc.visualPrompt || '', status: 'idle' },
      endFrame: sc.endFrame ?? { prompt: '', status: 'idle' },
      videoStatus: sc.videoStatus ?? 'idle',
      transition: sc.transition ?? 'crossfade',
      trimStartSec: typeof sc.trimStartSec === 'number' ? sc.trimStartSec : 0,
      trimEndSec: typeof sc.trimEndSec === 'number' ? sc.trimEndSec : sc.durationSec || 5,
    }));

    const sanitized: StudioProject = {
      id: candidate.id || `proj_${Math.random().toString(36).slice(2, 9)}`,
      title: candidate.title.trim() || 'Imported Project',
      logline: typeof candidate.logline === 'string' ? candidate.logline : '',
      genre: typeof candidate.genre === 'string' ? candidate.genre : 'Cinematic Realism',
      aspectRatio:
        candidate.aspectRatio === '9:16' ||
        candidate.aspectRatio === '1:1' ||
        candidate.aspectRatio === '2.39:1'
          ? candidate.aspectRatio
          : '16:9',
      fps: candidate.fps === 30 || candidate.fps === 60 ? candidate.fps : 24,
      ideaNotes: typeof candidate.ideaNotes === 'string' ? candidate.ideaNotes : '',
      storyScript: typeof candidate.storyScript === 'string' ? candidate.storyScript : '',
      chatHistory: Array.isArray(candidate.chatHistory) ? candidate.chatHistory : [],
      characters: Array.isArray(candidate.characters) ? candidate.characters : [],
      scenes: migratedScenes,
      audioClips: Array.isArray(candidate.audioClips) ? candidate.audioClips : [],
      colorGrade: candidate.colorGrade ?? {
        preset: 'Neutral',
        exposure: 0,
        contrast: 8,
        saturation: 5,
        temperature: 0,
        tint: 0,
        vignette: 12,
        lift: { r: 0, g: 0, b: 0 },
        gamma: { r: 0, g: 0, b: 0 },
        gain: { r: 0, g: 0, b: 0 },
      },
      creativeBrief: candidate.creativeBrief,
      originalIdea: typeof candidate.originalIdea === 'string' ? candidate.originalIdea : candidate.ideaNotes,
      productionBlueprint: candidate.productionBlueprint,
      blueprintVersions: Array.isArray(candidate.blueprintVersions) ? candidate.blueprintVersions : [],
      sceneAppearances: Array.isArray(candidate.sceneAppearances) ? candidate.sceneAppearances : [],
      blueprintChangeRequests: Array.isArray(candidate.blueprintChangeRequests) ? candidate.blueprintChangeRequests : [],
      ideaReferenceAttachments: Array.isArray(candidate.ideaReferenceAttachments) ? candidate.ideaReferenceAttachments : [],
      pipelineSchemaVersion: candidate.pipelineSchemaVersion,
      conceptVariations: Array.isArray(candidate.conceptVariations) ? candidate.conceptVariations : [],
      storyVersions: Array.isArray(candidate.storyVersions) ? candidate.storyVersions : [],
      stageApprovals: candidate.stageApprovals ?? parsed.stageApprovals ?? {},
      optionalSkips: candidate.optionalSkips ?? {},
      customAgents: Array.isArray(candidate.customAgents) ? candidate.customAgents : [],
      problemSolverLogs: Array.isArray(candidate.problemSolverLogs) ? candidate.problemSolverLogs : [],
      overlayClips: Array.isArray(candidate.overlayClips) ? candidate.overlayClips : [],
      subtitles: Array.isArray(candidate.subtitles) ? candidate.subtitles : [],
      markers: Array.isArray(candidate.markers) ? candidate.markers : [],
      colorStills: Array.isArray(candidate.colorStills) ? candidate.colorStills : [],
      customLuts: Array.isArray(candidate.customLuts) ? candidate.customLuts : [],
      trackStates: candidate.trackStates ?? {},
      videoTrackCount: candidate.videoTrackCount,
      audioTrackCount: candidate.audioTrackCount,
      subtitleStyle: candidate.subtitleStyle,
      markInSec: candidate.markInSec ?? null,
      markOutSec: candidate.markOutSec ?? null,
      mediaLibrary: Array.isArray(candidate.mediaLibrary) ? candidate.mediaLibrary : [],
      vaultFolders: Array.isArray(candidate.vaultFolders) ? candidate.vaultFolders : [],
      renderQueue: Array.isArray(candidate.renderQueue) ? candidate.renderQueue : [],
      exportHistory: Array.isArray(candidate.exportHistory) ? candidate.exportHistory : [],
      customExportPresets: Array.isArray(candidate.customExportPresets) ? candidate.customExportPresets : [],
      syncMeta: candidate.syncMeta,
      pipelineSnapshots: Array.isArray(candidate.pipelineSnapshots) ? candidate.pipelineSnapshots : [],
      ideaLab: candidate.ideaLab,
      ideaAssetFolders: Array.isArray(candidate.ideaAssetFolders) ? candidate.ideaAssetFolders : [],
      ideaAssetDocuments: Array.isArray(candidate.ideaAssetDocuments) ? candidate.ideaAssetDocuments : [],
      ideaBoard: Array.isArray(candidate.ideaBoard) ? candidate.ideaBoard : [],
      productionMode: candidate.productionMode,
      scriptDraftStatus: candidate.scriptDraftStatus,
      scriptLocked: candidate.scriptLocked,
      scriptRevisionLabel: candidate.scriptRevisionLabel,
      scriptRevisionColor: candidate.scriptRevisionColor,
      breakdownCategories: Array.isArray(candidate.breakdownCategories) ? candidate.breakdownCategories : undefined,
      productionElements: Array.isArray(candidate.productionElements) ? candidate.productionElements : undefined,
      archived: Boolean(candidate.archived),
      updatedAt: new Date().toISOString(),
    };

    return { ok: true, project: migrateProjectToV42Pipeline(sanitized) };
  } catch {
    return { ok: false, error: 'Could not parse JSON. Please select a valid .cxproj.json or .cxstudio file.' };
  }
}

export async function importNativeCxStudioOrJsonFile(
  file: File,
  existingProjectIds: string[] = []
): Promise<{ ok: true; project: StudioProject; restoredMediaCount: number } | { ok: false; error: string }> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.cxstudio') || lower.endsWith('.zip')) {
    const buf = await file.arrayBuffer();
    const unpacked = await unpackCxStudioArchive(new Uint8Array(buf), defaultBrowserMediaSaver, existingProjectIds);
    if (!unpacked.ok) return unpacked;
    return { ok: true, project: unpacked.project, restoredMediaCount: unpacked.restoredMediaCount };
  }
  const text = await file.text();
  const res = parseAndValidateProjectBundle(text);
  if (!res.ok) return res;
  return { ok: true, project: res.project, restoredMediaCount: 0 };
}
