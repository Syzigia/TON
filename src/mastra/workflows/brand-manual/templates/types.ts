import { z } from "zod"
import type { PhotoStudioLayer, PhotoStudioCanvas } from "@/types/photo-studio"
import type { BrandManualPageType, BrandManualLogoRole } from "./layout-templates"
import type { BrandManualStylePack } from "./style-packs"

// Type from the renderer that we elevate here
export type BrandManualPalette = {
  primary: string[]
  secondary: string[]
  accent: string[]
}

export type BrandManualLogoAsset = {
  path: string
  width: number
  height: number
  isSvg: boolean
}

export type BrandManualAssets = {
  logo: BrandManualLogoAsset
}

export type BrandManualSpecContext = {
  title: string
  fontPair: {
    heading: string
    body: string
  }
}

export type TemplateDimensions = {
  W: number
  H: number
  mX: number
  mY: number
}

export type TemplateCompileContext<TSlots> = {
  slots: TSlots
  canvas: PhotoStudioCanvas
  dimensions: TemplateDimensions
  theme: BrandManualStylePack
  palette: BrandManualPalette
  assets: BrandManualAssets
  spec: BrandManualSpecContext
}

export type BrandManualTemplate<TSlots> = {
  id: string
  pageType: BrandManualPageType
  name: string
  logoRoles: BrandManualLogoRole[]
  slotsSchema: z.ZodType<TSlots>
  compileToPhotoStudio: (context: TemplateCompileContext<TSlots>) => PhotoStudioLayer[]
}
