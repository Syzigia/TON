import {
  faAnchor,
  faAppleWhole,
  faBell,
  faBolt,
  faBook,
  faCloud,
  faComment,
  faCrown,
  faDroplet,
  faFire,
  faFish,
  faFlag,
  faGem,
  faHeart,
  faHouse,
  faLeaf,
  faMedal,
  faMoon,
  faPaperPlane,
  faPaw,
  faPuzzlePiece,
  faRocket,
  faShieldHalved,
  faSnowflake,
  faSun,
} from "@fortawesome/free-solid-svg-icons"

import type { PhotoStudioShapeKind } from "@/types/photo-studio"

type FontAwesomeIconDefinition = {
  iconName: string
  icon: [number, number, unknown, unknown, string]
}

export type PhotoStudioLibraryShapeKind = `lib:${string}`
export type PhotoStudioAddShapeKind =
  | PhotoStudioShapeKind
  | PhotoStudioLibraryShapeKind

export type PhotoStudioLibraryShape = {
  kind: PhotoStudioLibraryShapeKind
  label: string
  path: string
  viewBoxWidth: number
  viewBoxHeight: number
}

const FONT_AWESOME_SHAPE_SET: Array<{
  icon: FontAwesomeIconDefinition
  label: string
}> = [
  { icon: faHeart as FontAwesomeIconDefinition, label: "Heart" },
  { icon: faCloud as FontAwesomeIconDefinition, label: "Cloud" },
  { icon: faBolt as FontAwesomeIconDefinition, label: "Bolt" },
  { icon: faLeaf as FontAwesomeIconDefinition, label: "Leaf" },
  { icon: faMoon as FontAwesomeIconDefinition, label: "Moon" },
  { icon: faSun as FontAwesomeIconDefinition, label: "Sun" },
  { icon: faFlag as FontAwesomeIconDefinition, label: "Flag" },
  { icon: faShieldHalved as FontAwesomeIconDefinition, label: "Shield" },
  { icon: faDroplet as FontAwesomeIconDefinition, label: "Droplet" },
  { icon: faFire as FontAwesomeIconDefinition, label: "Flame" },
  { icon: faCrown as FontAwesomeIconDefinition, label: "Crown" },
  { icon: faGem as FontAwesomeIconDefinition, label: "Gem" },
  { icon: faHouse as FontAwesomeIconDefinition, label: "House" },
  { icon: faBell as FontAwesomeIconDefinition, label: "Bell" },
  { icon: faComment as FontAwesomeIconDefinition, label: "Bubble" },
  { icon: faBook as FontAwesomeIconDefinition, label: "Book" },
  {
    icon: faPuzzlePiece as FontAwesomeIconDefinition,
    label: "Puzzle",
  },
  { icon: faRocket as FontAwesomeIconDefinition, label: "Rocket" },
  {
    icon: faPaperPlane as FontAwesomeIconDefinition,
    label: "Paper Plane",
  },
  {
    icon: faSnowflake as FontAwesomeIconDefinition,
    label: "Snowflake",
  },
  {
    icon: faAppleWhole as FontAwesomeIconDefinition,
    label: "Apple",
  },
  { icon: faFish as FontAwesomeIconDefinition, label: "Fish" },
  { icon: faPaw as FontAwesomeIconDefinition, label: "Paw" },
  { icon: faAnchor as FontAwesomeIconDefinition, label: "Anchor" },
  { icon: faMedal as FontAwesomeIconDefinition, label: "Medal" },
]

export const PHOTO_STUDIO_LIBRARY_SHAPES: PhotoStudioLibraryShape[] =
  FONT_AWESOME_SHAPE_SET.map(({ icon, label }) => {
    const [viewBoxWidth, viewBoxHeight, , , path] = icon.icon
    return {
      kind: `lib:${icon.iconName}`,
      label,
      path,
      viewBoxWidth,
      viewBoxHeight,
    }
  })

export function isPhotoStudioLibraryShapeKind(
  kind: string
): kind is PhotoStudioLibraryShapeKind {
  return kind.startsWith("lib:")
}

export function getPhotoStudioLibraryShapeByKind(
  kind: PhotoStudioLibraryShapeKind
) {
  return (
    PHOTO_STUDIO_LIBRARY_SHAPES.find((shape) => shape.kind === kind) ?? null
  )
}
