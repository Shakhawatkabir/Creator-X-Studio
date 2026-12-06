export type LocalModelCategory = 'photoreal' | 'stylized' | 'anime' | 'base' | 'upscaler';

export interface LocalModelEntry {
  id: string;
  name: string;
  filename: string;
  subdir: 'checkpoints' | 'upscale_models';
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
