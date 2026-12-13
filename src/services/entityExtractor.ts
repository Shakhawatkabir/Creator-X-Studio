import type {
  CastMember,
  CharacterProfile,
  ContinuityState,
  HeroProp,
  ProductionDNA,
  SceneBeat,
  SceneItem,
  WorldLocation,
} from '../types/studio';

const STOP_NAMES = new Set([
  'the', 'a', 'an', 'in', 'on', 'at', 'to', 'from', 'by', 'with', 'for', 'of', 'and', 'or', 'but',
  'when', 'while', 'where', 'after', 'before', 'during', 'until', 'since', 'because', 'though',
  'suddenly', 'meanwhile', 'later', 'earlier', 'inside', 'outside', 'above', 'below', 'across',
  'then', 'there', 'here', 'this', 'that', 'these', 'those', 'their', 'his', 'her', 'its', 'our',
  'int', 'ext', 'scene', 'act', 'cut', 'fade', 'dissolve', 'title', 'super', 'voice', 'over',
  'morning', 'noon', 'afternoon', 'evening', 'night', 'midnight', 'dawn', 'dusk', 'day', 'continuous',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'north', 'south', 'east', 'west', 'city', 'street', 'road', 'highway', 'building', 'room', 'house',
  'cabin', 'forest', 'mountain', 'river', 'ocean', 'plane', 'car', 'train', 'ship', 'studio',
  'film', 'story', 'cinema', 'camera', 'shot', 'wide', 'close', 'medium', 'lead', 'protagonist',
  'supporting', 'antagonist', 'character', 'ally', 'mentor', 'witness', 'background',
]);

const PROP_KEYWORDS: { pattern: RegExp; label: string; significance: string }[] = [
  { pattern: /\b(?:antique\s+)?(?:brass\s+)?(?:pocket\s+)?compass\b/i, label: 'Brass Pocket Compass', significance: 'Navigational heirloom and emotional anchor' },
  { pattern: /\b(?:satellite|two-way|handheld)\s+radio\b/i, label: 'Emergency Radio', significance: 'Lifeline for rescue and rising tension' },
  { pattern: /\b(?:flight\s+)?(?:logbook|journal|notebook|diary)\b/i, label: 'Weathered Journal', significance: 'Holds backstory clues and motivation' },
  { pattern: /\b(?:encrypted\s+)?(?:drive|usb|chip|keycard|data\s+slate)\b/i, label: 'Encrypted Data Drive', significance: 'Central MacGuffin driving the conflict' },
  { pattern: /\b(?:locket|necklace|ring|watch|bracelet)\b/i, label: 'Heirloom Keepsake', significance: 'Personal bond symbol across scenes' },
  { pattern: /\b(?:map|blueprint|chart|photograph|photo|letter)\b/i, label: 'Creased Map / Photo', significance: 'Visual clue guiding the next destination' },
  { pattern: /\b(?:flashlight|flare|lantern|torch)\b/i, label: 'Signal Flare / Flashlight', significance: 'Key survival and lighting prop' },
  { pattern: /\b(?:satchel|backpack|briefcase|medkit|first-aid)\b/i, label: 'Field Satchel / Medkit', significance: 'Practical survival gear carried through scenes' },
  { pattern: /\b(?:jacket|coat|trench\s*coat|helmet|visor|glasses)\b/i, label: 'Signature Outerwear', significance: 'Defining silhouette and continuity anchor' },
];

const SLUGLINE_RE = /^(?:SCENE\s+\d+\s*[—–-]\s*)?(INT\.\/EXT\.|INT\/EXT\.|INT\.|EXT\.)\s+(.+?)(?:\s+[-–—]\s+(DAY|NIGHT|MORNING|AFTERNOON|EVENING|DAWN|DUSK|CONTINUOUS|LATER))?$/i;

function slugId(prefix: string, index: number, seed?: string): string {
  const clean = (seed || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);
  return clean ? `${prefix}-${index + 1}-${clean}` : `${prefix}-${index + 1}`;
}

function estimateHeightCm(ageStr: string, index: number): number {
  const num = parseInt(ageStr, 10);
  if (!Number.isNaN(num)) {
    if (num <= 8) return 122;
    if (num <= 12) return 145;
    if (num <= 17) return 170;
  }
  return [180, 173, 168, 176, 165][index % 5];
}

export interface ExtractedStoryEntities {
  castMembers: CastMember[];
  characters: CharacterProfile[];
  locations: WorldLocation[];
  props: HeroProp[];
  sceneBeats: SceneBeat[];
}

interface RawNameHit {
  name: string;
  age?: string;
  count: number;
  firstIndex: number;
  contextSnippet: string;
}

export function extractNamedCharactersFromText(
  storyText: string,
  existingCharacters: CharacterProfile[] = [],
  existingCastMembers: CastMember[] = [],
): { name: string; age: string; role: 'lead' | 'supporting' | 'minor'; archetype: string; context: string }[] {
  const text = (storyText || '').trim();
  const hits = new Map<string, RawNameHit>();

  const addHit = (rawName: string, age: string | undefined, idx: number, weight = 1) => {
    const cleaned = rawName.replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.length < 2 || cleaned.length > 32) return;
    const parts = cleaned.split(' ');
    if (parts.some((p) => STOP_NAMES.has(p.toLowerCase()))) return;
    if (/^(Lead|Key|Supporting|Minor|Character|Hero|Villain|Antagonist|Protagonist)\b/i.test(cleaned)) return;

    const key = cleaned.toLowerCase();
    const snippetStart = Math.max(0, idx - 50);
    const snippetEnd = Math.min(text.length, idx + 90);
    const snippet = text.slice(snippetStart, snippetEnd).replace(/\s+/g, ' ').trim();

    const prev = hits.get(key);
    if (prev) {
      prev.count += weight;
      if (!prev.age && age) prev.age = age;
    } else {
      hits.set(key, {
        name: cleaned,
        age,
        count: weight,
        firstIndex: idx,
        contextSnippet: snippet,
      });
    }
  };

  // 1. Explicit "Name (40)" or "Name, 16" patterns
  const nameAgeParenRe = /\b([A-Z][a-z]{1,18}(?:\s+[A-Z][a-z]{1,18})?)\s*\((\d{1,2})\)/g;
  let m: RegExpExecArray | null;
  while ((m = nameAgeParenRe.exec(text)) !== null) {
    addHit(m[1], m[2], m.index, 4);
  }

  const nameAgeCommaRe = /\b([A-Z][a-z]{1,18}(?:\s+[A-Z][a-z]{1,18})?),\s*(\d{1,2})(?:[- ]year[- ]old)?\b/g;
  while ((m = nameAgeCommaRe.exec(text)) !== null) {
    addHit(m[1], m[2], m.index, 4);
  }

  const ageBeforeNameRe = /\b(\d{1,2})[- ]year[- ]old\s+([A-Z][a-z]{1,18}(?:\s+[A-Z][a-z]{1,18})?)\b/g;
  while ((m = ageBeforeNameRe.exec(text)) !== null) {
    addHit(m[2], m[1], m.index, 4);
  }

  // 2. Screenplay uppercase character cues (e.g. "    ARISHA (V.O.)" or "\nDAVID\n")
  const lines = text.split(/\r?\n/);
  let offset = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (
      trimmed.length >= 2 &&
      trimmed.length <= 28 &&
      !SLUGLINE_RE.test(trimmed) &&
      /^[A-Z][A-Z\s.'-]{1,24}(?:\s*\((?:V\.O\.|O\.S\.|CONT'D)\))?$/.test(trimmed)
    ) {
      const bare = trimmed.replace(/\s*\([^)]*\)\s*/g, '').trim();
      const titleCased = bare
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
      addHit(titleCased, undefined, offset, 3);
    }
    offset += line.length + 1;
  }

  // 3. Capitalized names mid-sentence or with narrative verbs/titles
  const midSentenceNameRe = /(?<![.!?]\s)(?:^|\s|[,;:"'(])([A-Z][a-z]{2,16}(?:\s+[A-Z][a-z]{2,16})?)(?=\s+(?:is|was|has|had|looks|turns|runs|walks|whispers|shouts|grips|holds|flies|drives|watches|pulls|says|asks|tells|tries|finds|protects|leads|stands|sits|checks|and|with|\())/g;
  while ((m = midSentenceNameRe.exec(text)) !== null) {
    addHit(m[1], undefined, m.index, 2);
  }

  // 4. Title + Name (Dr. Maya, Captain Miller, Detective Arisha)
  const titledNameRe = /\b((?:Dr|Mr|Mrs|Ms|Capt|Captain|Det|Detective|Inspector|Agent)\.\s+[A-Z][a-z]{1,16}(?:\s+[A-Z][a-z]{1,16})?)\b/g;
  while ((m = titledNameRe.exec(text)) !== null) {
    addHit(m[1], undefined, m.index, 3);
  }

  // Merge duplicate first-name vs full-name hits (e.g. "David" and "David Miller")
  const merged: RawNameHit[] = [];
  const sortedRaw = Array.from(hits.values()).sort((a, b) => b.name.length - a.name.length);
  for (const item of sortedRaw) {
    const existing = merged.find(
      (x) =>
        x.name.toLowerCase() === item.name.toLowerCase() ||
        x.name.toLowerCase().startsWith(`${item.name.toLowerCase()} `),
    );
    if (existing) {
      existing.count += item.count;
      if (!existing.age && item.age) existing.age = item.age;
    } else {
      merged.push({ ...item });
    }
  }

  merged.sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex);

  if (merged.length > 0) {
    return merged.slice(0, 6).map((item, idx) => {
      const existingMember = existingCastMembers.find(
        (c) => c.name.toLowerCase() === item.name.toLowerCase(),
      );
      const existingChar = existingCharacters.find(
        (c) => c.name.toLowerCase() === item.name.toLowerCase(),
      );
      const role: 'lead' | 'supporting' | 'minor' =
        existingMember?.role || (idx === 0 ? 'lead' : idx <= 2 ? 'supporting' : 'minor');
      const archetype =
        existingMember?.archetype ||
        existingChar?.role ||
        (idx === 0 ? 'Protagonist' : idx === 1 ? 'Co-Lead / Ally' : 'Supporting Ensemble');
      const age = item.age || existingMember?.age || existingChar?.age || ['34', '26', '16', '45', '29', '52'][idx % 6];
      return {
        name: item.name,
        age,
        role,
        archetype,
        context: item.contextSnippet,
      };
    });
  }

  // Keep existing non-generic characters if user already named them
  const realExisting = existingCharacters.filter(
    (c) =>
      c.name.trim() &&
      !/^(Lead Protagonist|Key Ally|Antagonist|Mentor|Supporting Character)/i.test(c.name.trim()),
  );
  if (realExisting.length > 0) {
    return realExisting.map((c, idx) => ({
      name: c.name,
      age: c.age || '30',
      role: idx === 0 ? 'lead' : 'supporting',
      archetype: c.role || 'Character',
      context: c.appearance || c.personality || '',
    }));
  }

  // Grounded narrative descriptor fallback (never "Lead Protagonist")
  const lower = text.toLowerCase();
  const fallbackRoles: { test: RegExp; name: string; age: string; archetype: string }[] = [
    { test: /\bpilot|plane|cockpit|cessna\b/, name: 'The Bush Pilot', age: '38', archetype: 'Lead Survivor' },
    { test: /\bdetective|inspector|investigator|cop\b/, name: 'The Investigator', age: '32', archetype: 'Lead Detective' },
    { test: /\bdaughter|son|child|kid|teen\b/, name: 'Young Companion', age: '12', archetype: 'Heart / Stakes' },
    { test: /\bdoctor|scientist|engineer|astronaut\b/, name: 'The Specialist', age: '35', archetype: 'Lead Explorer' },
  ];
  const matched = fallbackRoles.filter((r) => r.test.test(lower));
  if (matched.length > 0) {
    return matched.slice(0, 3).map((mItem, idx) => ({
      name: mItem.name,
      age: mItem.age,
      role: idx === 0 ? 'lead' : 'supporting',
      archetype: mItem.archetype,
      context: text.slice(0, 120),
    }));
  }

  return [
    { name: 'Central Traveler', age: '32', role: 'lead', archetype: 'Central Figure', context: text.slice(0, 120) },
    { name: 'Trusted Companion', age: '28', role: 'supporting', archetype: 'Close Ally', context: text.slice(0, 120) },
  ];
}

export function extractWorldLocations(storyText: string, existing: WorldLocation[] = []): WorldLocation[] {
  const text = storyText || '';
  const found: WorldLocation[] = [];
  const seen = new Set<string>();

  const addLocation = (name: string, intExt: 'INT' | 'EXT' | 'INT/EXT', lighting: string, atmosphere: string) => {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    found.push({
      id: slugId('loc', found.length, clean),
      name: clean,
      intExt,
      lighting,
      atmosphere,
      sceneIds: [],
    });
  };

  for (const line of text.split(/\r?\n/)) {
    const m = SLUGLINE_RE.exec(line.trim());
    if (m) {
      const rawPrefix = m[1].toUpperCase();
      const intExt: 'INT' | 'EXT' | 'INT/EXT' = rawPrefix.includes('INT') && rawPrefix.includes('EXT')
        ? 'INT/EXT'
        : rawPrefix.startsWith('INT')
          ? 'INT'
          : 'EXT';
      const tod = (m[3] || 'DAY').toUpperCase();
      const lighting = tod === 'NIGHT' ? 'Low-key practicals & cool moonlight' : tod === 'DUSK' || tod === 'DAWN' ? 'Golden/blue hour rim lighting' : 'Naturalistic directional daylight';
      addLocation(m[2].trim(), intExt, lighting, `${tod.toLowerCase()} atmospheric continuity`);
    }
  }

  const locationPhrases: { re: RegExp; name: string; intExt: 'INT' | 'EXT'; lighting: string; atmosphere: string }[] = [
    { re: /\b(?:bush\s+plane|cessna|cockpit|airplane\s+cabin)\b/i, name: 'Cessna Bush Plane Cabin', intExt: 'INT', lighting: 'Overcast cockpit glare & instrument glow', atmosphere: 'Claustrophobic, vibrating turbulence' },
    { re: /\b(?:snowy|frozen|alaskan|mountain)\s+(?:ridge|forest|wilderness|valley|tundra)\b/i, name: 'Frozen Mountain Ridge', intExt: 'EXT', lighting: 'Cold diffused snow reflection', atmosphere: 'Vast, biting wind and isolation' },
    { re: /\b(?:neon|monsoon|rain-soaked|elevated)\s+(?:highway|city|street|alley)\b/i, name: 'Neon Rain-Soaked Highway', intExt: 'EXT', lighting: 'Wet asphalt crimson & cyan reflections', atmosphere: 'High-contrast nocturnal urban tension' },
    { re: /\b(?:abandoned\s+)?(?:cabin|shelter|watchtower|bunker|station)\b/i, name: 'Remote Timber Shelter', intExt: 'INT', lighting: 'Warm lantern key vs. cold window spill', atmosphere: 'Intimate refuge under threat' },
    { re: /\b(?:kitchen|living\s+room|apartment|home|house)\b/i, name: 'Family Home Interior', intExt: 'INT', lighting: 'Soft practical tungsten warmth', atmosphere: 'Grounded everyday warmth' },
    { re: /\b(?:hospital|clinic|lab|laboratory|facility|office)\b/i, name: 'Control / Medical Facility', intExt: 'INT', lighting: 'Crisp overhead fluorescent & monitor glow', atmosphere: 'Clinical urgency' },
  ];

  for (const loc of locationPhrases) {
    if (loc.re.test(text)) {
      addLocation(loc.name, loc.intExt, loc.lighting, loc.atmosphere);
    }
  }

  if (found.length === 0 && existing.length > 0) return existing;
  if (found.length === 0) {
    addLocation('Primary Story Environment', 'EXT', 'Naturalistic cinematic lighting', 'Atmospheric story setting');
  }
  return found.slice(0, 6);
}

export function extractHeroProps(
  storyText: string,
  characters: { id: string; name: string }[],
  existing: HeroProp[] = [],
): HeroProp[] {
  const text = storyText || '';
  const found: HeroProp[] = [];
  const seen = new Set<string>();

  for (const item of PROP_KEYWORDS) {
    const match = item.pattern.exec(text);
    if (match && !seen.has(item.label.toLowerCase())) {
      seen.add(item.label.toLowerCase());
      const windowText = text.slice(Math.max(0, match.index - 80), Math.min(text.length, match.index + 80)).toLowerCase();
      const owner = characters.find((c) => windowText.includes(c.name.toLowerCase().split(' ')[0])) || characters[0];
      found.push({
        id: slugId('prop', found.length, item.label),
        name: item.label,
        linkedCharacterId: owner?.id,
        significance: item.significance,
        sceneIds: [],
      });
    }
  }

  if (found.length === 0 && existing.length > 0) return existing;
  return found.slice(0, 8);
}

export function extractSceneBeatsFromStory(
  storyText: string,
  scriptText: string,
  characters: CastMember[],
  locations: WorldLocation[],
  props: HeroProp[],
  existingScenes: SceneItem[] = [],
): SceneBeat[] {
  const source = (scriptText || storyText || '').trim();
  if (existingScenes.length > 0 && !source) {
    return existingScenes.map((s, idx) => ({
      id: `SCN-${String(idx + 1).padStart(2, '0')}`,
      order: idx + 1,
      slugline: s.title.toUpperCase().startsWith('INT') || s.title.toUpperCase().startsWith('EXT')
        ? s.title.toUpperCase()
        : `EXT. ${(s.location || s.title || 'STORY LOCATION').toUpperCase()} - DAY`,
      summary: s.description || '',
      emotionalShift: 'Grounded → Rising Stakes',
      characterIds: characters.slice(0, 2).map((c) => c.id),
      locationId: locations[idx % Math.max(1, locations.length)]?.id || '',
      propIds: props.slice(0, 1).map((p) => p.id),
      estimatedShots: 4,
    }));
  }

  // Parse screenplay sluglines if present
  const lines = source.split(/\r?\n/);
  const parsedBlocks: { slugline: string; body: string }[] = [];
  let current: { slugline: string; bodyLines: string[] } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (SLUGLINE_RE.test(trimmed)) {
      if (current) {
        parsedBlocks.push({ slugline: current.slugline, body: current.bodyLines.join(' ').trim() });
      }
      current = { slugline: trimmed.replace(/^SCENE\s+\d+\s*[—–-]\s*/i, '').toUpperCase(), bodyLines: [] };
    } else if (current && trimmed) {
      current.bodyLines.push(trimmed);
    }
  }
  if (current) {
    parsedBlocks.push({ slugline: current.slugline, body: current.bodyLines.join(' ').trim() });
  }

  const beatsSource = parsedBlocks.length > 0
    ? parsedBlocks
    : source
        .split(/\n\s*\n|(?<=[.!?])\s+(?=[A-Z])/)
        .map((s) => s.trim())
        .filter((s) => s.length > 20)
        .reduce<string[]>((acc, chunk) => {
          if (acc.length < 4) acc.push(chunk);
          else acc[acc.length - 1] = `${acc[acc.length - 1]} ${chunk}`;
          return acc;
        }, [])
        .map((body, idx) => ({
          slugline: `${locations[idx % Math.max(1, locations.length)]?.intExt || 'EXT'}. ${(locations[idx % Math.max(1, locations.length)]?.name || `ACT ${idx + 1} SETTING`).toUpperCase()} - ${idx % 2 === 0 ? 'DAY' : 'DUSK'}`,
          body,
        }));

  const safeBlocks = beatsSource.length > 0
    ? beatsSource
    : [{ slugline: `EXT. ${(locations[0]?.name || 'OPENING LOCATION').toUpperCase()} - DAY`, body: source || 'Opening story beat introducing the central conflict.' }];

  const shifts = ['Warm → Sudden Tension', 'Urgent → Survival Resolve', 'Quiet → Emotional Turn', 'Climax → Earned Catharsis'];

  return safeBlocks.slice(0, 8).map((block, idx) => {
    const sceneId = `SCN-${String(idx + 1).padStart(2, '0')}`;
    const lowerBody = `${block.slugline} ${block.body}`.toLowerCase();
    const matchedChars = characters.filter((c) =>
      lowerBody.includes(c.name.toLowerCase().split(' ')[0]),
    );
    const charIds = (matchedChars.length > 0 ? matchedChars : characters.slice(0, 2)).map((c) => c.id);
    const matchedLoc = locations.find((l) => lowerBody.includes(l.name.toLowerCase().split(' ')[0])) || locations[idx % Math.max(1, locations.length)];
    const matchedProps = props.filter((p) => lowerBody.includes(p.name.toLowerCase().split(' ').pop() || ''));

    if (matchedLoc && !matchedLoc.sceneIds.includes(sceneId)) {
      matchedLoc.sceneIds.push(sceneId);
    }
    for (const p of matchedProps) {
      if (!p.sceneIds.includes(sceneId)) p.sceneIds.push(sceneId);
    }

    const summary = block.body.length > 220 ? `${block.body.slice(0, 217).trim()}...` : block.body;
    return {
      id: sceneId,
      order: idx + 1,
      slugline: block.slugline,
      summary: summary || 'Dramatic scene beat advancing the central conflict.',
      emotionalShift: shifts[idx % shifts.length],
      characterIds: charIds,
      locationId: matchedLoc?.id || '',
      propIds: matchedProps.map((p) => p.id),
      estimatedShots: 4,
    };
  });
}

export function characterProfileToCastMember(
  char: CharacterProfile,
  idx: number,
  storyText = '',
  props: HeroProp[] = [],
  sceneBeats: SceneBeat[] = [],
): CastMember {
  const defaultScenes = sceneBeats
    .filter((b) => b.characterIds.includes(char.id))
    .map((b) => b.id);
  const linkedSceneIds = defaultScenes.length > 0 ? defaultScenes : sceneBeats.slice(0, 2).map((b) => b.id);

  const states: ContinuityState[] = [
    {
      id: `${char.id}-state-default`,
      label: 'State 1: Default / Opening',
      visualNotes: char.facialTraits || 'Clean natural features, steady expression',
      wardrobe: char.outfit || 'Grounded story-accurate wardrobe',
      linkedSceneIds: linkedSceneIds.slice(0, 1).length > 0 ? linkedSceneIds.slice(0, 1) : ['SCN-01'],
      heroImageUrl: char.referenceImageUrl || char.turnaround?.front,
      turnaroundUrls: {
        front: char.turnaround?.front || char.referenceImageUrl,
        threeQuarter: char.turnaround?.threeQuarter,
        side: char.turnaround?.side,
        fullBody: char.turnaround?.fullBody,
        back: char.turnaround?.back,
        expressions: char.turnaround?.expressions,
      },
    },
  ];

  if (/\b(crash|storm|rain|snow|blood|injur|chase|battle|wreck)\b/i.test(storyText)) {
    states.push({
      id: `${char.id}-state-weathered`,
      label: 'State 2: Post-Incident / Weathered',
      visualNotes: 'Subtle scrape, windswept hair, weather-worn texture',
      wardrobe: `${char.outfit || 'Hero wardrobe'} (weathered / dust & moisture)`,
      linkedSceneIds: linkedSceneIds.slice(1).length > 0 ? linkedSceneIds.slice(1) : ['SCN-02', 'SCN-03'],
    });
  }

  return {
    id: char.id,
    name: char.name,
    age: char.age || '30',
    role: idx === 0 ? 'lead' : idx <= 2 ? 'supporting' : 'minor',
    archetype: char.role || (idx === 0 ? 'Lead' : 'Supporting'),
    physicalDNA: [char.appearance, char.facialTraits, char.hairstyle].filter(Boolean).join('. '),
    heightCm: estimateHeightCm(char.age || '30', idx),
    linkedPropIds: props.filter((p) => p.linkedCharacterId === char.id).map((p) => p.id),
    continuityStates: states,
    activeStateId: states[0].id,
    voiceProfile: {
      tone: char.voiceStyle || 'Grounded, expressive cinema delivery',
      accent: 'Neutral natural',
      pacing: idx === 0 ? 'Measured & deliberate' : 'Responsive & dynamic',
      sampleLine: `We keep moving together until we reach the ridge.`,
    },
    isLocked: char.approvalStatus === 'approved' || char.lockLevel === 'hard',
  };
}

export function extractFullStoryEntities(params: {
  storyText: string;
  scriptText?: string;
  dna?: Partial<ProductionDNA>;
  existingCharacters?: CharacterProfile[];
  existingCastMembers?: CastMember[];
  existingLocations?: WorldLocation[];
  existingProps?: HeroProp[];
  existingScenes?: SceneItem[];
}): ExtractedStoryEntities {
  const {
    storyText,
    scriptText = '',
    dna,
    existingCharacters = [],
    existingCastMembers = [],
    existingLocations = [],
    existingProps = [],
    existingScenes = [],
  } = params;

  const combinedText = [storyText, scriptText].filter(Boolean).join('\n\n');
  const rawNames = extractNamedCharactersFromText(combinedText, existingCharacters, existingCastMembers);
  const styleLabel = dna?.visualStyle || 'Cinematic Live-Action';
  const toneLabel = dna?.toneArc || 'Grounded Cinematic';

  const characters: CharacterProfile[] = rawNames.map((item, idx) => {
    const prevChar = existingCharacters.find(
      (c) => c.name.toLowerCase() === item.name.toLowerCase(),
    );
    const id = prevChar?.id || slugId('char', idx, item.name);
    return {
      ...(prevChar || {}),
      id,
      name: item.name,
      role: item.archetype,
      age: item.age,
      appearance: prevChar?.appearance || `${item.name} (${item.age}), expressive grounded presence suited for ${styleLabel}`,
      facialTraits: prevChar?.facialTraits || 'Natural expressive eyes, authentic skin texture, distinct silhouette',
      hairstyle: prevChar?.hairstyle || 'Practical character-appropriate hair',
      skinTone: prevChar?.skinTone || 'Naturalistic cinema lighting complexion',
      bodyProportions: prevChar?.bodyProportions || 'Natural human proportions',
      expressionGuidelines: prevChar?.expressionGuidelines || `Embodies ${toneLabel} emotional arc`,
      outfit: prevChar?.outfit || `Practical ${styleLabel} wardrobe anchored to story setting`,
      outfitVariants: prevChar?.outfitVariants || [
        {
          id: `${id}-out-1`,
          name: 'Primary Story Wardrobe',
          description: `Story-accurate ${styleLabel} outfit`,
          colorsAndMaterials: 'Natural layered textiles, muted cinema tones',
          accessories: 'Story-relevant personal gear',
        },
      ],
      lockLevel: prevChar?.lockLevel || 'soft',
      continuityRules: prevChar?.continuityRules || `Maintain ${item.name}'s facial identity, age (${item.age}), and wardrobe continuity across scenes.`,
      personality: prevChar?.personality || item.context || `${toneLabel}; driven by clear personal stakes`,
      voiceStyle: prevChar?.voiceStyle || `Authentic natural cadence matching ${toneLabel}`,
      visualPrompt: prevChar?.visualPrompt || `${styleLabel} character portrait of ${item.name}, age ${item.age}, ${toneLabel} lighting, 85mm cinema prime`,
      seed: prevChar?.seed || Math.floor(100000 + idx * 7193 + (item.name.charCodeAt(0) || 65) * 97),
      approvalStatus: prevChar?.approvalStatus || 'draft',
      updatedAt: new Date().toISOString(),
    };
  });

  const locations = extractWorldLocations(combinedText, existingLocations);
  const props = extractHeroProps(combinedText, characters, existingProps);
  const provisionalCast = characters.map((c, idx) => {
    const existingMember = existingCastMembers.find((m) => m.id === c.id || m.name.toLowerCase() === c.name.toLowerCase());
    if (existingMember) {
      return {
        ...existingMember,
        name: c.name,
        age: c.age,
        role: rawNames[idx]?.role || existingMember.role,
        archetype: c.role,
      };
    }
    return characterProfileToCastMember(c, idx, combinedText, props, []);
  });

  const sceneBeats = extractSceneBeatsFromStory(
    storyText,
    scriptText,
    provisionalCast,
    locations,
    props,
    existingScenes,
  );

  // Backfill linkedSceneIds on initial cast continuity states
  const castMembers = provisionalCast.map((member) => {
    const memberScenes = sceneBeats.filter((b) => b.characterIds.includes(member.id)).map((b) => b.id);
    return {
      ...member,
      linkedPropIds: props.filter((p) => p.linkedCharacterId === member.id).map((p) => p.id),
      continuityStates: member.continuityStates.map((st, stIdx) => ({
        ...st,
        linkedSceneIds: st.linkedSceneIds.length > 0
          ? st.linkedSceneIds
          : (stIdx === 0 ? memberScenes.slice(0, 1) : memberScenes.slice(1)),
      })),
    };
  });

  return {
    castMembers,
    characters,
    locations,
    props,
    sceneBeats,
  };
}
