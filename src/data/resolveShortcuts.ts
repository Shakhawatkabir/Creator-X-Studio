export interface ResolveShortcutEntry {
  key: string;
  action: string;
  page: 'Global' | 'Edit' | 'Color' | 'Fairlight' | 'Deliver';
  resolveId: string;
}

/**
 * Curated DaVinci Resolve 21 keybindings imported from the user's `DaVinci Resolve Keys.txt`
 * and wired live across Global, Edit, Color, Fairlight, and Deliver pages.
 */
export const RESOLVE_SHORTCUTS: ResolveShortcutEntry[] = [
  // Global & Workspace
  { key: 'Ctrl + ,', action: 'System & User Preferences', page: 'Global', resolveId: 'resolvePreferences' },
  { key: 'Ctrl + Alt + K', action: 'Keyboard Customization / Shortcuts', page: 'Global', resolveId: 'resolveCustomizedActions' },
  { key: 'Ctrl + S', action: 'Save Project', page: 'Global', resolveId: 'fileSaveProject' },
  { key: 'Ctrl + E', action: 'Export Project Backup (.json)', page: 'Global', resolveId: 'fileExportProject' },
  { key: 'Ctrl + Shift + O', action: 'Export Timeline to DaVinci Resolve (.fcpxml)', page: 'Global', resolveId: 'fileExportXml' },
  { key: 'Shift + 0', action: 'Open Project Manager', page: 'Global', resolveId: 'fileProjectManager' },
  { key: 'Shift + 9', action: 'Open Project Settings', page: 'Global', resolveId: 'fileProjectSettings' },
  { key: 'Ctrl + Z  /  `', action: 'Undo (30-step project history)', page: 'Global', resolveId: 'editUndo' },
  { key: 'Ctrl + Shift + Z  /  Ctrl + Y', action: 'Redo', page: 'Global', resolveId: 'editRedo' },
  { key: 'Ctrl + Shift + /  /  Ctrl + K', action: 'Search Menus & Quick Command Palette', page: 'Global', resolveId: 'helpMenuSearch' },
  { key: 'Ctrl + J', action: 'Toggle AI Director History Drawer', page: 'Global', resolveId: 'aiDrawerToggle' },
  { key: 'Shift + 4 / 6 / 7 / 8', action: 'Jump to Edit / Color / Fairlight / Deliver', page: 'Global', resolveId: 'workspacePrimaryWorkspace*' },
  { key: 'Alt + 1 .. 9', action: 'Jump to any of the 9 Studio Pages', page: 'Global', resolveId: 'workspacePageDirect' },

  // Edit Page
  { key: 'A / T / B', action: 'Pointer (Select) / Trim (Roll) / Blade Mode', page: 'Edit', resolveId: 'editPointer / editTrim / editBlade' },
  { key: 'Ctrl + \\  /  Ctrl + B', action: 'Razor Split Clip at Playhead', page: 'Edit', resolveId: 'editM2SplitClip / editBladeRazor' },
  { key: 'Space  /  J / K / L', action: 'Play/Pause & Reverse/Stop/Forward Shuttle', page: 'Edit', resolveId: 'controlPlayToggle / JKL' },
  { key: 'Shift + J / K / L', action: 'Fast Reverse (-4x) / Slow (0.5x) / Fast Forward (4x)', page: 'Edit', resolveId: 'controlFast*' },
  { key: 'Ctrl + /', action: 'Toggle Loop Playback', page: 'Edit', resolveId: 'controlLoop' },
  { key: 'Left / Right', action: 'Step 1 Frame Reverse / Forward', page: 'Edit', resolveId: 'controlStep*' },
  { key: 'Shift + Left / Right', action: 'Large Step 1 Second Reverse / Forward', page: 'Edit', resolveId: 'controlLargeStep*' },
  { key: 'Up / Down', action: 'Jump to Previous / Next Edit Point', page: 'Edit', resolveId: 'controlClipPrev / Next' },
  { key: 'Shift + Up / Down', action: 'Jump to Previous / Next Marker', page: 'Edit', resolveId: 'controlMarkersPrev / Next' },
  { key: 'Home / End', action: 'Jump to Timeline Start / End', page: 'Edit', resolveId: 'controlTimelineStart / End' },
  { key: '[  /  ]', action: 'Jump to Previous / Next Keyframe on Active Clip', page: 'Edit', resolveId: 'controlKeyframePrev / Next' },
  { key: 'I / O / Alt+I / Alt+O / Alt+X', action: 'Mark In / Out / Reset In / Reset Out / Clear In-Out', page: 'Edit', resolveId: 'markIn / Out / Reset' },
  { key: 'Shift + I / Shift + O', action: 'Jump Playhead to Mark In / Mark Out', page: 'Edit', resolveId: 'controlGotoIn / Out' },
  { key: 'X', action: 'Mark Clip (Set In/Out to Active Scene)', page: 'Edit', resolveId: 'markClip' },
  { key: 'M / Alt + M', action: 'Add Marker / Clear Nearest Marker', page: 'Edit', resolveId: 'markMarkerAdd / Clear' },
  { key: 'G', action: 'Flag / Unflag Active Clip', page: 'Edit', resolveId: 'markFlagAdd' },
  { key: 'D', action: 'Enable / Disable Active Clip (Opacity Toggle)', page: 'Edit', resolveId: 'editClipEnabled' },
  { key: 'Shift + D', action: 'Bypass / Enable Color Grades & Resolve FX', page: 'Edit', resolveId: 'viewBypassColorGrades' },
  { key: 'F9 / Shift + F12', action: 'Insert Clip at Playhead / Append Clip at End', page: 'Edit', resolveId: 'editInsert / AppendAtEnd' },
  { key: 'Ctrl + T', action: 'Apply Cross Dissolve Transition to Active Clip', page: 'Edit', resolveId: 'editAddTransition' },
  { key: 'Alt + C  /  Alt + V', action: 'Copy / Paste Clip Attributes (Transform, Crop, FX, Grade)', page: 'Edit', resolveId: 'editPasteAttributes' },
  { key: 'Shift + [  /  Shift + ]', action: 'Trim Clip Duration Shorter / Longer (-0.5s / +0.5s)', page: 'Edit', resolveId: 'editNudgeTrimStepTrimStart/End' },
  { key: 'Ctrl + Shift + ,  /  .', action: 'Swap Selected Clip Left / Right', page: 'Edit', resolveId: 'editNudgeSwapEditReverse/Forward' },
  { key: 'Ctrl + Shift + L', action: 'Toggle Linked Selection', page: 'Edit', resolveId: 'editLinkedSelection' },
  { key: 'N', action: 'Toggle Magnetic Snapping', page: 'Edit', resolveId: 'editSnapping' },
  { key: 'Ctrl + Shift + 1 / 2', action: 'Toggle V1 / V2 Track Visibility', page: 'Edit', resolveId: 'editEnableDisableToggleVideoTrack1/2' },
  { key: 'Ctrl + = / - / 0 / Shift + Z', action: 'Timeline Zoom In / Out / Default / Fit', page: 'Edit', resolveId: 'viewZoomSub*' },
  { key: 'Z  /  Q  /  P  /  Shift + `', action: 'Fit Viewer / Dual Viewer / Cinema Mode / Transform Overlay', page: 'Edit', resolveId: 'viewViewer*' },
  { key: 'Ctrl + 1 / 6 / 7 / 9', action: 'Focus Media Pool / Effects / Index / Inspector', page: 'Edit', resolveId: 'viewActiveWindowSelection*' },
  { key: 'Shift + Space', action: 'Open Effects Library', page: 'Edit', resolveId: 'editSearchInEffects' },
  { key: 'Shift + Backspace  /  Del', action: 'Ripple Delete Selected Clip / Overlay / Subtitle', page: 'Edit', resolveId: 'editDelete' },

  // Color Page
  { key: 'Shift + D', action: 'Bypass / Enable Color Grade', page: 'Color', resolveId: 'viewBypassColorGrades' },
  { key: 'Ctrl + D', action: 'Toggle Primary Node ON/OFF', page: 'Color', resolveId: 'nodesToggleCurrent' },
  { key: 'Alt + D', action: 'Toggle All Serial Nodes ON/OFF', page: 'Color', resolveId: 'nodesToggleAll' },
  { key: 'Alt + Shift + C', action: 'Auto Color Balance', page: 'Color', resolveId: 'sessionAutoColor' },
  { key: 'Ctrl + Alt + G', action: 'Grab Still to Gallery', page: 'Color', resolveId: 'viewStillsStillGrab' },
  { key: 'Ctrl + Alt + N / B', action: 'Apply Next / Previous Saved Still', page: 'Color', resolveId: 'viewStillsStillNext/Prev' },
  { key: 'Ctrl + W', action: 'Toggle Reference Wipe Before/After Compare', page: 'Color', resolveId: 'viewReferenceWipeToggle' },
  { key: 'Shift + =  /  Shift + -', action: 'Apply Grade from 1 Clip Prior / 2 Clips Prior', page: 'Color', resolveId: 'sessionGradeFromOneClipPrior' },
  { key: 'Ctrl + Home', action: 'Reset Active Color Grade to Neutral', page: 'Color', resolveId: 'sessionBaseMemoryReset' },
  { key: 'Ctrl + Shift + W', action: 'Cycle Scopes (Parade / Waveform / Histogram)', page: 'Color', resolveId: 'workspaceVideoScopesToggle' },
  { key: 'Alt + Z', action: 'Toggle HSL Qualifier ↔ RGB Curves', page: 'Color', resolveId: 'viewTogglePrimariesLogMode' },
  { key: 'Up / Down  /  Home / End', action: 'Previous / Next / First / Last Clip', page: 'Color', resolveId: 'controlClipPrev/Next' },
  { key: 'Numpad 7/4, 8/5, 9/6, +/-', action: 'Printer Lights (R±, G±, B±, Exposure±)', page: 'Color', resolveId: 'sessionPrinterLights*' },

  // Fairlight Page
  { key: 'Space', action: 'Audition / Stop Selected Channel', page: 'Fairlight', resolveId: 'controlPlayToggle' },
  { key: 'Tab / Left / Right', action: 'Select Next / Previous Console Channel', page: 'Fairlight', resolveId: 'FairlightTimeline.trimMoveEditSelection*' },
  { key: 'R', action: 'Start / Stop Live Microphone Voiceover Recording', page: 'Fairlight', resolveId: 'fairlightRecordToggle' },
  { key: 'M / S', action: 'Mute / Solo Selected Channel', page: 'Fairlight', resolveId: 'fairlightMuteSolo' },
  { key: 'Ctrl + Alt + = / -', action: 'Channel Volume +1% / -1% (±1 dB)', page: 'Fairlight', resolveId: 'clipAudioIncreaseAudioLevel1dB' },
  { key: 'Alt + Shift + = / -', action: 'Channel Volume +5% / -5% (±3 dB)', page: 'Fairlight', resolveId: 'clipAudioIncreaseAudioLevel3dB' },
  { key: 'Ctrl + Shift + D', action: 'Duplicate Selected Audio Track', page: 'Fairlight', resolveId: 'FairlightTimeline.editDuplicateSelection' },
  { key: 'Alt + Shift + F', action: 'Auto-Duck Music Under Voiceover', page: 'Fairlight', resolveId: 'FairlightTimeline.trimCrossfadeSelection' },
  { key: 'Del / Shift + Backspace', action: 'Delete Selected Audio Track', page: 'Fairlight', resolveId: 'editDelete' },

  // Deliver Page
  { key: 'Space / J / K / L', action: 'Play / Pause / Step Preview Monitor', page: 'Deliver', resolveId: 'controlPlayToggle' },
  { key: 'Up / Down / Home / End', action: 'Previous / Next / First / Last Scene', page: 'Deliver', resolveId: 'controlClipPrev/Next' },
  { key: 'Ctrl + /', action: 'Toggle Preview Loop', page: 'Deliver', resolveId: 'controlLoop' },
  { key: 'Shift + D', action: 'Bypass / Enable Grade Preview', page: 'Deliver', resolveId: 'viewBypassColorGrades' },
  { key: 'Ctrl + Enter', action: 'Add Current Settings to Render Queue', page: 'Deliver', resolveId: 'deliverAddToQueue' },
  { key: 'Ctrl + Shift + Enter', action: 'Start Render All Queued Jobs', page: 'Deliver', resolveId: 'deliverRenderAll' },
  { key: 'Ctrl + Shift + O', action: 'Export DaVinci Resolve Timeline (.fcpxml)', page: 'Deliver', resolveId: 'fileExportXml' },
];
