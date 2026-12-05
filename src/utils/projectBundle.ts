import type { StudioProject } from '../types/studio';

export interface OrganizedProjectBundle {
  format: 'creator-x-studio-bundle';
  schemaVersion: '3.2';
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
      '02_storyboard_and_media': {
        scenes: project.scenes,
      },
      '03_characters': {
        characters: project.characters,
      },
      '04_audio_and_voice': {
        audioClips: project.audioClips,
      },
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
      scenes: candidate.scenes,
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
      storyVersions: Array.isArray(candidate.storyVersions) ? candidate.storyVersions : [],
      stageApprovals: candidate.stageApprovals ?? parsed.stageApprovals ?? {},
      overlayClips: Array.isArray(candidate.overlayClips) ? candidate.overlayClips : [],
      subtitles: Array.isArray(candidate.subtitles) ? candidate.subtitles : [],
      markers: Array.isArray(candidate.markers) ? candidate.markers : [],
      colorStills: Array.isArray(candidate.colorStills) ? candidate.colorStills : [],
      mediaLibrary: Array.isArray(candidate.mediaLibrary) ? candidate.mediaLibrary : [],
      updatedAt: new Date().toISOString(),
    };

    return { ok: true, project: sanitized };
  } catch {
    return { ok: false, error: 'Could not parse JSON. Please select a valid .cxproj.json file.' };
  }
}
