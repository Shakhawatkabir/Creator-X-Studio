export type LocalModelCategory =
  | 'photoreal'
  | 'stylized'
  | 'anime'
  | 'base'
  | 'upscaler'
  | 'video'
  | 'music';

export interface LocalModelEntry {
  id: string;
  name: string;
  filename: string;
  subdir: 'checkpoints' | 'upscale_models' | 'text_encoders';
  category: LocalModelCategory;
  sizeMb: number;
  vramGb: string;
  recommended?: boolean;
  description: string;
  bestFor: string[];
  url: string;
}

export const LOCAL_MODEL_CATALOG: LocalModelEntry[] = [
  {
    id: 'juggernaut-xl-v9',
    name: 'Juggernaut XL v9 (RunDiffusion Photo)',
    filename: 'Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
    subdir: 'checkpoints',
    category: 'photoreal',
    sizeMb: 6778,
    vramGb: '12 GB+',
    recommended: true,
    description:
      'Flagship photorealistic SDXL checkpoint for cinema stills, dramatic lighting, skin texture, and zero-watermark studio frames.',
    bestFor: ['Movie', 'Short Film', 'Documentary', 'Talking Head'],
    url: 'https://huggingface.co/RunDiffusion/Juggernaut-XL-v9/resolve/main/Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
  },
  {
    id: 'dreamshaper-8',
    name: 'DreamShaper 8 (Fast Hybrid / Stylized)',
    filename: 'DreamShaper_8_pruned.safetensors',
    subdir: 'checkpoints',
    category: 'stylized',
    sizeMb: 2034,
    vramGb: '6 GB+',
    recommended: true,
    description:
      'Ultra-fast SD 1.5 checkpoint for rapid storyboards, promo ads, stylized concept art, and 3D-inspired frames.',
    bestFor: ['Promo', 'Storyboard', '3D & Stylized', 'Fast Draft'],
    url: 'https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors',
  },
  {
    id: 'ltx-video-2b-v095',
    name: 'LTX-Video 2B v0.9.5 (Local AI Video I2V / T2V)',
    filename: 'ltx-video-2b-v0.9.5.safetensors',
    subdir: 'checkpoints',
    category: 'video',
    sizeMb: 6047,
    vramGb: '12 GB+',
    recommended: true,
    description:
      'Real-time open-weights Lightricks LTX-Video 2B diffusion checkpoint for Image-to-Video & Text-to-Video motion synthesis on Intel Arc / CUDA.',
    bestFor: ['Video Studio', 'I2V Motion', 'T2V'],
    url: 'https://huggingface.co/Lightricks/LTX-Video/resolve/main/ltx-video-2b-v0.9.5.safetensors',
  },
  {
    id: 't5xxl-fp8-scaled',
    name: 'T5-XXL FP8 Text Encoder (For LTX-Video)',
    filename: 't5xxl_fp8_e4m3fn_scaled.safetensors',
    subdir: 'text_encoders',
    category: 'video',
    sizeMb: 4918,
    vramGb: 'CPU / 8 GB',
    recommended: true,
    description:
      'Required T5-XXL FP8 text encoder paired with LTX-Video (runs cleanly on System RAM with COMFYUI_CPU_TEXT_ENCODER=1).',
    bestFor: ['LTX-Video', 'Video Prompts'],
    url: 'https://huggingface.co/Comfy-Org/mochi_preview_repackaged/resolve/main/split_files/text_encoders/t5xxl_fp8_e4m3fn_scaled.safetensors',
  },
  {
    id: 'ace-step-v1-35b',
    name: 'ACE-Step v1 3.5B (Local AI Music Score)',
    filename: 'ace_step_v1_3.5b.safetensors',
    subdir: 'checkpoints',
    category: 'music',
    sizeMb: 7343,
    vramGb: '12 GB+',
    recommended: true,
    description:
      'All-in-one ComfyUI diffusion music generation checkpoint for underscores, cinematic cues, and multi-genre tracks.',
    bestFor: ['Music Underscore', 'Audio Studio', 'Video Scoring'],
    url: 'https://huggingface.co/Comfy-Org/ACE-Step_ComfyUI_repackaged/resolve/main/all_in_one/ace_step_v1_3.5b.safetensors',
  },
  {
    id: 'realvis-xl-v4',
    name: 'RealVisXL V4.0 (True Realism)',
    filename: 'RealVisXL_V4.0.safetensors',
    subdir: 'checkpoints',
    category: 'photoreal',
    sizeMb: 6615,
    vramGb: '12 GB+',
    description:
      'Clean natural photography and portrait lighting engine ideal for interviews, close-ups, and commercial shoots.',
    bestFor: ['Talking Head', 'Documentary', 'Product Ad'],
    url: 'https://huggingface.co/SG161222/RealVisXL_V4.0/resolve/main/RealVisXL_V4.0.safetensors',
  },
  {
    id: 'animagine-xl-31',
    name: 'Animagine XL 3.1 (Anime & 2D Film)',
    filename: 'animagine-xl-3.1.safetensors',
    subdir: 'checkpoints',
    category: 'anime',
    sizeMb: 6617,
    vramGb: '12 GB+',
    description:
      'High-detail anime and 2D theatrical animation SDXL model with expressive characters and clean line art.',
    bestFor: ['Animated', 'Music Video', 'Character Design'],
    url: 'https://huggingface.co/cagliostrolab/animagine-xl-3.1/resolve/main/animagine-xl-3.1.safetensors',
  },
  {
    id: 'sdxl-base-10',
    name: 'Stable Diffusion XL Base 1.0',
    filename: 'sd_xl_base_1.0.safetensors',
    subdir: 'checkpoints',
    category: 'base',
    sizeMb: 6615,
    vramGb: '12 GB+',
    description:
      'Official Stability AI SDXL 1.0 base checkpoint for broad compatibility with custom ComfyUI workflows and LoRAs.',
    bestFor: ['Movie', 'Custom Workflows', 'Reference'],
    url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors',
  },
  {
    id: 'ultrasharp-4x',
    name: '4x-UltraSharp Detail Upscaler',
    filename: '4x-UltraSharp.pth',
    subdir: 'upscale_models',
    category: 'upscaler',
    sizeMb: 64,
    vramGb: '4 GB+',
    recommended: true,
    description:
      'Crisp 4x neural detail upscaler model for ComfyUI upscale workflows and sharp film-still exports.',
    bestFor: ['4x Upscale', 'Deliverables', 'Print & 4K'],
    url: 'https://huggingface.co/Kim2091/UltraSharp/resolve/main/4x-UltraSharp.pth',
  },
];
