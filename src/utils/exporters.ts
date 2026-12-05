import type { StudioProject } from '../types/studio';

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

export function exportFullProjectJson(project: StudioProject) {
  downloadTextFile(
    `${slugify(project.title)}-project.json`,
    JSON.stringify(project, null, 2),
    'application/json'
  );
}

export function exportIdeaAndStoryMarkdown(project: StudioProject) {
  const md = [
    `# ${project.title}`,
    '',
    `**Genre:** ${project.genre} | **Aspect Ratio:** ${project.aspectRatio} | **FPS:** ${project.fps}`,
    '',
    `## Logline`,
    project.logline,
    '',
    `## Idea & Brainstorm Notes`,
    project.ideaNotes,
    '',
    `## Story / Script`,
    project.storyScript,
    '',
    `## Scene Breakdown (${project.scenes.length} Scenes)`,
    ...project.scenes.flatMap((s) => [
      `### Scene ${s.order}: ${s.title} (${s.durationSec}s)`,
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
    ]),
  ].join('\n');

  downloadTextFile(`${slugify(project.title)}-story-storyboard.md`, md, 'text/markdown');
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

  let cursor = 0;
  let idx = 1;
  const blocks: string[] = [];

  for (const scene of project.scenes) {
    const text = (scene.voiceoverText || scene.dialogue || '').trim();
    if (text) {
      blocks.push(`${idx}\n${fmt(cursor)} --> ${fmt(cursor + scene.durationSec)}\n${text}\n`);
      idx++;
    }
    cursor += scene.durationSec;
  }

  downloadTextFile(
    `${slugify(project.title)}-subtitles.srt`,
    blocks.join('\n') || '1\n00:00:00,000 --> 00:00:05,000\nNo voiceover or dialogue text yet.\n'
  );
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
