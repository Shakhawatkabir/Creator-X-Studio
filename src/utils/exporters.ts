import type { ColorGradeSettings, IdeaBoardItem, StudioProject } from '../types/studio';
import { useStudioStore } from '../store/useStudioStore';
import { generateCubeLutString } from './lutCube';

export interface ExportMetadataOverrides {
  author?: string;
  copyright?: string;
  cameraPreset?: string;
}

function resolveExportMetadata(overrides?: ExportMetadataOverrides): ExportMetadataOverrides {
  if (overrides) return overrides;
  try {
    const ui = useStudioStore.getState()?.uiPreferences;
    if (ui) {
      return {
        author: ui.metadataAuthor?.trim() || undefined,
        copyright: ui.metadataCopyright?.trim() || undefined,
        cameraPreset: ui.metadataCameraPreset?.trim() || undefined,
      };
    }
  } catch {
    // ignore in isolated runtime contexts
  }
  return {};
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'creator-x-project';

export function buildFullProjectExportPayload(
  project: StudioProject,
  metadata?: ExportMetadataOverrides
) {
  const meta = resolveExportMetadata(metadata);
  const hasMeta = Boolean(meta.author || meta.copyright || meta.cameraPreset);
  return {
    ...project,
    ...(hasMeta
      ? {
          exportMetadata: {
            ...(meta.author ? { author: meta.author } : {}),
            ...(meta.copyright ? { copyright: meta.copyright } : {}),
            ...(meta.cameraPreset ? { cameraPreset: meta.cameraPreset } : {}),
            exportedAt: new Date().toISOString(),
          },
        }
      : {}),
  };
}

export function exportFullProjectJson(
  project: StudioProject,
  metadata?: ExportMetadataOverrides
) {
  downloadTextFile(
    `${slugify(project.title)}-project.json`,
    JSON.stringify(buildFullProjectExportPayload(project, metadata), null, 2),
    'application/json'
  );
}

export function buildIdeaAndStoryMarkdown(
  project: StudioProject,
  metadata?: ExportMetadataOverrides
): string {
  const meta = resolveExportMetadata(metadata);
  const metaBits: string[] = [];
  if (meta.author) metaBits.push(`**Author:** ${meta.author}`);
  if (meta.copyright) metaBits.push(`**Copyright:** ${meta.copyright}`);
  if (meta.cameraPreset) metaBits.push(`**Camera Profile:** ${meta.cameraPreset}`);

  const brief = project.creativeBrief;
  const board = project.ideaBoard ?? [];
  const actSplit = Math.max(1, Math.ceil(project.scenes.length / 3));

  return [
    `# ${project.title}`,
    '',
    `**Genre:** ${project.genre || 'Unset'} | **Aspect Ratio:** ${project.aspectRatio} | **FPS:** ${project.fps}`,
    ...(metaBits.length > 0 ? [metaBits.join(' | ')] : []),
    '',
    ...(brief
      ? [
          `## Creative Brief`,
          `- **Goal:** ${brief.goal}`,
          `- **Audience:** ${brief.audience}`,
          `- **Platform:** ${brief.platform}`,
          `- **Language:** ${brief.language}`,
          `- **Target Duration:** ${brief.targetDurationSec}s`,
          `- **Tone:** ${brief.toneTags.join(', ')}`,
          `- **Visual Direction:** ${brief.styleRef}`,
          '',
        ]
      : []),
    `## Logline`,
    project.logline || '—',
    '',
    `## Idea & Brainstorm Notes`,
    project.ideaNotes || '—',
    '',
    `## Story / Script`,
    project.storyScript || '—',
    '',
    ...(board.length > 0
      ? [
          `## Idea Board / Alternate Branches (${board.length})`,
          ...board.flatMap((b, i) => [
            `### ${i + 1}. ${b.title} [${b.format} · ${b.status.toUpperCase()}]`,
            `- **Logline:** ${b.logline || '—'}`,
            `- **Notes:** ${b.ideaNotes || '—'}`,
            ...(b.tags.length > 0 ? [`- **Tags:** ${b.tags.join(', ')}`] : []),
            '',
          ]),
        ]
      : []),
    `## Scene Breakdown (${project.scenes.length} Scenes)`,
    ...project.scenes.flatMap((s, idx) => {
      const actHeader =
        project.scenes.length >= 6 && idx % actSplit === 0
          ? [`### Act ${idx === 0 ? 'I — Setup' : idx === actSplit ? 'II — Confrontation' : 'III — Resolution'}`, '']
          : [];
      return [
        ...actHeader,
        `#### Scene ${s.order}: ${s.title} (${s.durationSec}s)`,
        `- **Description:** ${s.description}`,
        `- **Camera:** ${s.cameraMove}`,
        `- **Lighting:** ${s.lighting}`,
        `- **Visual Prompt:** ${s.visualPrompt}`,
        `- **Start Frame Prompt:** ${s.startFrame.prompt}`,
        `- **End Frame Prompt:** ${s.endFrame.prompt}`,
        `- **Voiceover:** ${s.voiceoverText || '—'}`,
        `- **Dialogue:** ${s.dialogue || '—'}`,
        `- **SFX Cues:** ${s.sfxCues || '—'}`,
        `- **Music Mood:** ${s.musicMood || '—'}`,
        '',
      ];
    }),
  ].join('\n');
}

export function exportIdeaAndStoryMarkdown(
  project: StudioProject,
  metadata?: ExportMetadataOverrides
) {
  const md = buildIdeaAndStoryMarkdown(project, metadata);
  downloadTextFile(`${slugify(project.title)}-story-storyboard.md`, md, 'text/markdown');
}

export function buildIdeaAndStoryTxt(
  project: StudioProject,
  metadata?: ExportMetadataOverrides
): string {
  const meta = resolveExportMetadata(metadata);
  const brief = project.creativeBrief;
  const board = project.ideaBoard ?? [];
  const totalSec = Math.round(project.scenes.reduce((a, s) => a + s.durationSec, 0));
  const actSplit = Math.max(1, Math.ceil(project.scenes.length / 3));

  const lines: string[] = [
    '====================================================================',
    `${project.title.toUpperCase()} — CREATOR X PRODUCTION PLAN`,
    '====================================================================',
    `Genre: ${project.genre || 'Unset'} | Format: ${project.aspectRatio} | FPS: ${project.fps} | Scenes: ${project.scenes.length} (${totalSec}s)`,
  ];
  if (meta.author || meta.copyright) {
    lines.push(
      [meta.author ? `Author: ${meta.author}` : '', meta.copyright ? `Copyright: ${meta.copyright}` : '']
        .filter(Boolean)
        .join(' | ')
    );
  }
  lines.push('', '--- 1. LOGLINE ---', project.logline || '(Empty)', '');
  lines.push('--- 2. IDEA & STORY NOTES ---', project.ideaNotes || '(Empty)', '');

  if (brief) {
    lines.push(
      '--- 3. CREATIVE BRIEF ---',
      `Goal: ${brief.goal}`,
      `Audience: ${brief.audience} | Platform: ${brief.platform} | Language: ${brief.language}`,
      `Target Runtime: ${brief.targetDurationSec}s | Tone: ${brief.toneTags.join(', ')}`,
      `Visual Style: ${brief.styleRef}`,
      ''
    );
  }

  lines.push('--- 4. SCREENPLAY / VOICEOVER SCRIPT ---', project.storyScript || '(Empty)', '');

  if (board.length > 0) {
    lines.push(`--- 5. SAVED IDEA BOARD (${board.length}) ---`);
    board.forEach((b, i) => {
      lines.push(
        `[${i + 1}] ${b.title} (${b.format} · ${b.status.toUpperCase()})`,
        `    Logline: ${b.logline || '—'}`,
        `    Notes: ${b.ideaNotes || '—'}`,
        ''
      );
    });
  }

  lines.push(`--- 6. SCENE BREAKDOWN (${project.scenes.length} SCENES) ---`);
  project.scenes.forEach((s, idx) => {
    if (project.scenes.length >= 6 && idx % actSplit === 0) {
      lines.push(
        '',
        `>> ACT ${idx === 0 ? 'I — SETUP' : idx === actSplit ? 'II — CONFRONTATION' : 'III — RESOLUTION'}`
      );
    }
    lines.push(
      `[S${String(s.order).padStart(2, '0')}] ${s.title} (${s.durationSec}s · ${s.cameraMove} · ${s.lighting})`,
      `  Action: ${s.description}`,
      `  Visual Prompt: ${s.visualPrompt}`,
      `  Audio / VO: ${s.voiceoverText || s.dialogue || s.sfxCues || '—'}`,
      ''
    );
  });

  return lines.join('\n');
}

export function exportIdeaAndStoryTxt(
  project: StudioProject,
  metadata?: ExportMetadataOverrides
) {
  const txt = buildIdeaAndStoryTxt(project, metadata);
  downloadTextFile(`${slugify(project.title)}-production-plan.txt`, txt);
}

export function exportIdeaBoardItemFile(item: IdeaBoardItem, format: 'md' | 'txt') {
  const slug = slugify(item.title);
  if (format === 'md') {
    const md = [
      `# ${item.title}`,
      '',
      `**Format:** ${item.format} | **Status:** ${item.status.toUpperCase()}${
        item.targetDurationSec ? ` | **Runtime:** ${item.targetDurationSec}s` : ''
      }`,
      ...(item.tags.length > 0 ? [`**Tags:** ${item.tags.join(', ')}`] : []),
      '',
      '## Logline',
      item.logline || '—',
      '',
      '## Idea Notes',
      item.ideaNotes || '—',
      ...(item.storyScript ? ['', '## Script Draft', item.storyScript] : []),
    ].join('\n');
    downloadTextFile(`${slug}-idea.md`, md, 'text/markdown');
    return;
  }
  const txt = [
    `=== ${item.title.toUpperCase()} ===`,
    `Format: ${item.format} | Status: ${item.status.toUpperCase()}`,
    `Tags: ${item.tags.join(', ') || 'None'}`,
    '',
    'LOGLINE:',
    item.logline || '—',
    '',
    'IDEA NOTES:',
    item.ideaNotes || '—',
    ...(item.storyScript ? ['', 'SCRIPT DRAFT:', item.storyScript] : []),
  ].join('\n');
  downloadTextFile(`${slug}-idea.txt`, txt);
}

export function exportAllPromptsTxt(project: StudioProject) {
  const lines = [
    `=== ${project.title.toUpperCase()} — MASTER PROMPT PACK ===`,
    '',
    '--- CHARACTERS ---',
    ...project.characters.map((c) => `[${c.name} | Seed ${c.seed}]\n${c.visualPrompt}\n`),
    '--- SCENES ---',
    ...project.scenes.map(
      (s) =>
        `[Scene ${s.order}: ${s.title}]\nMaster: ${s.visualPrompt}\nStart Frame: ${s.startFrame.prompt}\nEnd Frame: ${s.endFrame.prompt}\n`
    ),
  ].join('\n');
  downloadTextFile(`${slugify(project.title)}-prompts.txt`, lines);
}

export function exportStoryboardCsv(project: StudioProject) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Order',
    'Title',
    'DurationSec',
    'Description',
    'CameraMove',
    'Lighting',
    'VisualPrompt',
    'StartFramePrompt',
    'EndFramePrompt',
    'Voiceover',
    'SFX',
    'MusicMood',
  ];
  const rows = project.scenes.map((s) =>
    [
      s.order,
      s.title,
      s.durationSec,
      s.description,
      s.cameraMove,
      s.lighting,
      s.visualPrompt,
      s.startFrame.prompt,
      s.endFrame.prompt,
      s.voiceoverText,
      s.sfxCues,
      s.musicMood,
    ]
      .map(esc)
      .join(',')
  );
  downloadTextFile(
    `${slugify(project.title)}-storyboard.csv`,
    [headers.join(','), ...rows].join('\n'),
    'text/csv'
  );
}

export function exportSubtitlesSrt(project: StudioProject) {
  const fmt = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  const blocks: string[] = [];

  if (project.subtitles && project.subtitles.length > 0) {
    project.subtitles.forEach((sub, i) => {
      blocks.push(
        `${i + 1}\n${fmt(sub.startTimeSec)} --> ${fmt(sub.startTimeSec + sub.durationSec)}\n${sub.text}\n`
      );
    });
  } else {
    let cursor = 0;
    let idx = 1;
    for (const scene of project.scenes) {
      const text = (scene.voiceoverText || scene.dialogue || '').trim();
      if (text) {
        blocks.push(`${idx}\n${fmt(cursor)} --> ${fmt(cursor + scene.durationSec)}\n${text}\n`);
        idx++;
      }
      cursor += scene.durationSec;
    }
  }

  downloadTextFile(
    `${slugify(project.title)}-subtitles.srt`,
    blocks.join('\n') || '1\n00:00:00,000 --> 00:00:05,000\nNo voiceover or dialogue text yet.\n'
  );
}

export function exportColorCubeLut(
  project: StudioProject,
  gradeOverride?: ColorGradeSettings,
  labelSuffix = ''
) {
  const grade = gradeOverride ?? project.colorGrade;
  const title = `${project.title}${labelSuffix ? ` - ${labelSuffix}` : ''} (${grade.preset})`;
  const cubeText = generateCubeLutString(grade, title, 17);
  downloadTextFile(`${slugify(project.title)}${labelSuffix ? `-${slugify(labelSuffix)}` : ''}.cube`, cubeText);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Exports a genuine Final Cut Pro XML v1.10 (`.fcpxml`) timeline directly importable
 * into real DaVinci Resolve 21 (`File -> Import -> Timeline...`) and Premiere Pro!
 */
export function exportDaVinciFcpxml(project: StudioProject) {
  const fps = project.fps || 24;
  const [width, height] =
    project.aspectRatio === '9:16'
      ? [1080, 1920]
      : project.aspectRatio === '1:1'
        ? [1080, 1080]
        : [1920, 1080];

  const toRational = (sec: number) => `${Math.round(sec * fps)}/${fps}s`;
  const totalSec = Math.max(1, project.scenes.reduce((a, s) => a + s.durationSec, 0));

  let cursor = 0;
  const spineClips = project.scenes
    .map((sc) => {
      const start = cursor;
      cursor += sc.durationSec;
      const safeTitle = escapeXml(`S${sc.order} ${sc.title}`);
      const note = escapeXml(sc.visualPrompt || sc.description || '');
      const markersXml = (project.markers ?? [])
        .filter((m) => m.sec >= start && m.sec < cursor)
        .map(
          (m) =>
            `            <marker start="${toRational(m.sec - start)}" duration="1/${fps}s" value="${escapeXml(m.label)}"/>`
        )
        .join('\n');

      return `          <gap name="${safeTitle}" offset="${toRational(start)}" duration="${toRational(sc.durationSec)}" start="0s">
            <note>${note}</note>
${markersXml ? `${markersXml}\n` : ''}          </gap>`;
    })
    .join('\n');

  const overlayTitlesXml = (project.overlayClips ?? [])
    .map(
      (ov, idx) =>
        `          <!-- V2 Overlay ${idx + 1}: ${escapeXml(ov.name)} (${ov.startTimeSec}s + ${ov.durationSec}s) "${escapeXml(ov.text || ov.kind)}" -->`
    )
    .join('\n');

  const audioNotesXml = project.audioClips
    .map(
      (a, idx) =>
        `          <!-- Audio ${idx + 1} [${a.type.toUpperCase()}]: ${escapeXml(a.name)} @ ${a.startTimeSec}s (${a.durationSec}s, vol ${a.volume}%) -->`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat${height}p${fps}" frameDuration="1/${fps}s" width="${width}" height="${height}" colorSpace="1-1-1 (Rec. 709)"/>
  </resources>
  <library>
    <event name="${escapeXml(project.title)}">
      <project name="${escapeXml(project.title)} — Timeline 1">
        <sequence format="r1" duration="${toRational(totalSec)}" tcStart="3600s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
${spineClips}
${overlayTitlesXml}
${audioNotesXml}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>`;

  downloadTextFile(`${slugify(project.title)}-resolve.fcpxml`, xml, 'application/xml;charset=utf-8');
}

/**
 * Exports an industry-standard CMX 3600 `.edl` Edit Decision List for DaVinci Resolve / Avid / Premiere.
 */
export function exportCmx3600Edl(project: StudioProject) {
  const fps = project.fps || 24;
  const toTc = (sec: number) => {
    const h = Math.floor(sec / 3600) + 1;
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const f = Math.floor((sec - Math.floor(sec)) * fps);
    return [h, m, s, f].map((n) => String(n).padStart(2, '0')).join(':');
  };

  const lines: string[] = [
    `TITLE: ${project.title.toUpperCase()}`,
    `FCM: NON-DROP FRAME`,
    '',
  ];

  let recCursor = 0;
  project.scenes.forEach((sc, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    const reel = `AX${String(sc.order).padStart(3, '0')}`;
    const srcIn = toTc(sc.trimStartSec || 0);
    const srcOut = toTc((sc.trimStartSec || 0) + sc.durationSec);
    const recIn = toTc(recCursor);
    const recOut = toTc(recCursor + sc.durationSec);
    const transCode = sc.transition === 'cut' ? 'C       ' : 'D    024';

    lines.push(`${num}  ${reel}      V     ${transCode} ${srcIn} ${srcOut} ${recIn} ${recOut}`);
    lines.push(`* FROM CLIP NAME: S${sc.order}_${sc.title.replace(/\s+/g, '_')}`);
    if (sc.voiceoverText) {
      lines.push(`* COMMENT: VO - ${sc.voiceoverText.slice(0, 100)}`);
    }
    lines.push('');
    recCursor += sc.durationSec;
  });

  downloadTextFile(`${slugify(project.title)}-timeline.edl`, lines.join('\n'));
}

export function exportCharacterBibleJson(project: StudioProject) {
  downloadTextFile(
    `${slugify(project.title)}-characters.json`,
    JSON.stringify(project.characters, null, 2),
    'application/json'
  );
}

export function exportColorPresetJson(project: StudioProject) {
  downloadTextFile(
    `${slugify(project.title)}-color-grade.json`,
    JSON.stringify(project.colorGrade, null, 2),
    'application/json'
  );
}
