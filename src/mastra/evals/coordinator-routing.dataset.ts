export type CoordinatorRoutingCase = {
  id: string
  prompt: string
  expectedAgents: string[]
}

export const coordinatorRoutingDataset: CoordinatorRoutingCase[] = [
  {
    id: "background-removal-basic",
    prompt: "remove background from logo.png",
    expectedAgents: ["production-agent"],
  },
  {
    id: "photo-enhancement-basic",
    prompt: "increase contrast and sharpen portrait.jpg",
    expectedAgents: ["photos-agent"],
  },
  {
    id: "mixed-image-sequence",
    prompt: "remove background and then enhance contrast on hero-shot.png",
    expectedAgents: ["production-agent", "photos-agent"],
  },
  {
    id: "audio-normalize",
    prompt: "normalize audio for podcast.wav",
    expectedAgents: ["audio-video-agent"],
  },
  {
    id: "audio-transcribe",
    prompt: "transcribe interview.m4a",
    expectedAgents: ["audio-video-agent"],
  },
  {
    id: "audio-pipeline-sequence",
    prompt: "remove silence and normalize conference.mp3",
    expectedAgents: ["audio-video-agent"],
  },
  {
    id: "pdf-merge",
    prompt: "merge proposal-a.pdf and proposal-b.pdf",
    expectedAgents: ["pdf-agent"],
  },
  {
    id: "pdf-split",
    prompt: "split contract.pdf into separate pages",
    expectedAgents: ["pdf-agent"],
  },
  {
    id: "pdf-compress",
    prompt: "compress handbook.pdf",
    expectedAgents: ["pdf-agent"],
  },
  {
    id: "webp-conversion",
    prompt: "convert banner.png to webp",
    expectedAgents: ["production-agent"],
  },
  {
    id: "vectorize-logo",
    prompt: "vectorize badge.png",
    expectedAgents: ["production-agent"],
  },
  {
    id: "resize-image",
    prompt: "resize poster.jpg to 150%",
    expectedAgents: ["production-agent"],
  },
  {
    id: "watermark-proof",
    prompt: "add a proof watermark to ad.png",
    expectedAgents: ["production-agent"],
  },
  {
    id: "research-report",
    prompt: "investiga tendencias de branding para fintech",
    expectedAgents: ["creative-agent"],
  },
  {
    id: "social-copy-spanish",
    prompt:
      "crea 3 copies para redes sociales para una publicacion de lanzamiento informal en Instagram",
    expectedAgents: ["creative-agent"],
  },
  {
    id: "social-copy-humanize",
    prompt:
      "humaniza este texto para un post de LinkedIn sobre consultoria empresarial",
    expectedAgents: ["creative-agent"],
  },
  {
    id: "brand-manual-spanish",
    prompt: "crea un manual de marca con logo.svg y colores #0F172A #22C55E",
    expectedAgents: ["brand-manual-agent"],
  },
  {
    id: "brand-manual-english",
    prompt:
      "create a brand manual for Atlas using atlas-logo.svg with primary colors #111827 and #F59E0B",
    expectedAgents: ["brand-manual-agent"],
  },
  {
    id: "brand-guide-vs-research",
    prompt:
      "make a brand guide for a hospitality logo instead of researching trends",
    expectedAgents: ["brand-manual-agent"],
  },
  {
    id: "research-report-english",
    prompt: "research current trends in hospitality design",
    expectedAgents: ["creative-agent"],
  },
  {
    id: "visual-moodboard-spanish",
    prompt: "crea un moodboard visual con referencias para una app fintech B2B",
    expectedAgents: ["creative-agent"],
  },
  {
    id: "visual-moodboard-palette-spanish",
    prompt:
      "crea un moodboard visual con referencias, tendencias y paleta de color para una app fintech B2B",
    expectedAgents: ["creative-agent"],
  },
  {
    id: "blur-detection",
    prompt: "detect blurry photos in campaign-set",
    expectedAgents: ["photos-agent"],
  },
  {
    id: "lut-application",
    prompt: "apply a cinematic LUT to scene01.jpg",
    expectedAgents: ["photos-agent"],
  },
  {
    id: "pdf-to-images",
    prompt: "convert catalog.pdf to images",
    expectedAgents: ["pdf-agent"],
  },
  {
    id: "audio-highlights",
    prompt: "extract highlights from webinar.mp4",
    expectedAgents: ["audio-video-agent"],
  },
  {
    id: "background-then-photo-pipeline",
    prompt: "quitar fondo y luego mejorar brillo y contraste de producto.png",
    expectedAgents: ["production-agent", "photos-agent"],
  },
]
