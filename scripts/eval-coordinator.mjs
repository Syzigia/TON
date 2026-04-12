const dataset = [
  ["remove background from logo.png", ["production-agent"]],
  ["increase contrast and sharpen portrait.jpg", ["photos-agent"]],
  [
    "remove background and then enhance contrast on hero-shot.png",
    ["production-agent", "photos-agent"],
  ],
  ["normalize audio for podcast.wav", ["audio-video-agent"]],
  ["transcribe interview.m4a", ["audio-video-agent"]],
  ["remove silence and normalize conference.mp3", ["audio-video-agent"]],
  ["merge proposal-a.pdf and proposal-b.pdf", ["pdf-agent"]],
  ["split contract.pdf into separate pages", ["pdf-agent"]],
  ["compress handbook.pdf", ["pdf-agent"]],
  ["convert banner.png to webp", ["production-agent"]],
  ["vectorize badge.png", ["production-agent"]],
  ["resize poster.jpg to 150%", ["production-agent"]],
  ["add a proof watermark to ad.png", ["production-agent"]],
  ["investiga tendencias de branding para fintech", ["creative-agent"]],
  [
    "crea 3 copies para redes sociales para una publicacion de lanzamiento informal en Instagram",
    ["creative-agent"],
  ],
  [
    "humaniza este texto para un post de LinkedIn sobre consultoria empresarial",
    ["creative-agent"],
  ],
  [
    "crea un manual de marca con logo.svg y colores #0F172A #22C55E",
    ["brand-manual-agent"],
  ],
  [
    "create a brand manual for Atlas using atlas-logo.svg with primary colors #111827 and #F59E0B",
    ["brand-manual-agent"],
  ],
  [
    "make a brand guide for a hospitality logo instead of researching trends",
    ["brand-manual-agent"],
  ],
  ["research current trends in hospitality design", ["creative-agent"]],
  [
    "crea un moodboard visual con referencias para una app fintech B2B",
    ["creative-agent"],
  ],
  [
    "crea un moodboard visual con referencias, tendencias y paleta de color para una app fintech B2B",
    ["creative-agent"],
  ],
  ["detect blurry photos in campaign-set", ["photos-agent"]],
  ["apply a cinematic LUT to scene01.jpg", ["photos-agent"]],
  ["convert catalog.pdf to images", ["pdf-agent"]],
  ["extract highlights from webinar.mp4", ["audio-video-agent"]],
  [
    "quitar fondo y luego mejorar brillo y contraste de producto.png",
    ["production-agent", "photos-agent"],
  ],
]

function normalize(text) {
  return text.trim().toLowerCase().replace(/\\/g, "/")
}

function predictAgents(prompt) {
  const normalized = normalize(prompt)
  const predicted = []

  const needsBackground =
    /remove\s+background|background\s+remov|transparent\s+background|sin\s+fondo|quitar\s+fondo|eliminar\s+fondo|fondo\s+transparente/i.test(
      normalized
    )
  const needsPhoto =
    /contrast|brightness|color|saturation|temperature|tint|sharpen|sharpness|clarity|vignette|grain|gamma|recover\s+highlights?|shadow|blur|blurry|detect\s+blurr?|lut|photo\s+pipeline|contraste|brillo|saturaci[oó]n|temperatura|nitidez|sombras|luces|recuperar\s+luces|borros[ao]s?|desenfoque/i.test(
      normalized
    )
  const needsAudioVideo =
    /remove[\s-]?silence|silenc(?:e|ios?)|normalize-audio|normalizar?\s+audio|transcrib|highlight|loudness|lufs|audio\s+pipeline|\.(mp3|wav|m4a|aac|ogg|flac|opus|mp4|mov|m4v|webm|avi|mkv|flv|wmv)\b/i.test(
      normalized
    )
  const needsPdf =
    /\bpdf\b|merge|split|compress|metadata|extract text|pdf to images|images to pdf|\.(pdf)\b/i.test(
      normalized
    )
  const needsCreative =
    /\bresearch\b|investiga|tendencias|topic|report|trends|moodboard|referencias\s+visuales|inspiraci[oó]n\s+visual/i.test(
      normalized
    )
  const needsSocialCopy =
    /social\s+(?:media\s+)?copy|social\s+caption|\b(?:instagram|linkedin|tiktok|reels|facebook|threads|x)\s+(?:caption|post|copy)\b|\bcaption(?:s)?\b|\bcopywriting\b|\bcop(?:y|ies)\s+(?:para|de)\s+redes|redes\s+sociales|\bpost\s+(?:text|copy|caption)\b|texto\s+(?:para|de)\s+(?:post|publicacion(?:es)?|redes)|publicaci(?:on|ones).*\bredes|humaniz(?:a|ar|ado).*(?:texto|copy|caption|post|copies)|copies?\s+(?:para|de)\s+(?:instagram|linkedin|tiktok|reels|facebook|threads|x)|gancho\s+(?:para|de)\s+(?:post|redes|instagram|tiktok|reels|linkedin)/i.test(
      normalized
    )
  const needsBrandManual =
    /\bbrand\s+manual\b|\bbrand\s+guide\b|\bbrand\s+book\b|\bbrand\s+guidelines?\b|\bmanual\s+de\s+marca\b|\blineamientos?\s+de\s+marca\b|\bgu[ií]a\s+de\s+marca\b|\bmanual\s+corporativo\b/i.test(
      normalized
    )
  const needsProduction =
    /\bresize\b|vectorize|convert|watermark|webp|enhanc/i.test(normalized)

  const hasAudioOrVideoPath =
    /\.(mp3|wav|m4a|aac|ogg|flac|opus|mp4|mov|m4v|webm|avi|mkv|flv|wmv)\b/i.test(
      normalized
    )
  const hasImagePath =
    /\.(png|jpg|jpeg|webp|gif|bmp|tif|tiff|avif|heic|svg)\b/i.test(normalized)
  const shouldSkipPhotoForMediaHighlights =
    hasAudioOrVideoPath &&
    !hasImagePath &&
    /extract\s+highlights?/i.test(normalized)
  const shouldSkipPhotoForCreativeResearch =
    !hasImagePath && !hasAudioOrVideoPath && (needsCreative || needsSocialCopy)

  if (needsBrandManual) {
    return ["brand-manual-agent"]
  }

  if (needsBackground) predicted.push("production-agent")
  if (
    needsPhoto &&
    !shouldSkipPhotoForMediaHighlights &&
    !shouldSkipPhotoForCreativeResearch
  ) {
    predicted.push("photos-agent")
  }
  if (needsAudioVideo) predicted.push("audio-video-agent")
  if (predicted.length === 0 && needsPdf) predicted.push("pdf-agent")
  if (predicted.length === 0 && (needsCreative || needsSocialCopy)) {
    predicted.push("creative-agent")
  }
  if (predicted.length === 0 && needsProduction) {
    predicted.push("production-agent")
  }

  return predicted
}

const failures = []

for (const [prompt, expected] of dataset) {
  const actual = predictAgents(prompt)
  if (
    actual.length !== expected.length ||
    actual.some((agent, index) => agent !== expected[index])
  ) {
    failures.push(
      `expected "${expected.join(" -> ")}" but got "${actual.join(" -> ") || "none"}" for prompt "${prompt}"`
    )
  }
}

if (failures.length > 0) {
  console.error("Coordinator routing eval failed:")
  for (const failure of failures) {
    console.error(`- ${failure}`)
  }
  process.exit(1)
}

console.log(`Coordinator routing eval passed (${dataset.length} cases).`)
