import { useCallback, useEffect, useState } from "react"
import type { Canvas as FabricCanvas } from "fabric"

import type { PhotoStudioSurfaceState } from "@/types/photo-studio"
import type { PhotoStudioFabricModule } from "@/lib/photo-studio-fabric-adapter"

type UsePhotoStudioCanvasBootstrapProps = {
  canvasElement: HTMLCanvasElement | null
  containerElement: HTMLDivElement | null
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) {
    return error.message
  }

  return "The studio surface could not be initialized."
}

export function usePhotoStudioCanvasBootstrap({
  canvasElement,
  containerElement,
}: UsePhotoStudioCanvasBootstrapProps) {
  const [bootVersion, setBootVersion] = useState(0)
  const [canvasInstance, setCanvasInstance] = useState<FabricCanvas | null>(
    null
  )
  const [fabricModule, setFabricModule] =
    useState<PhotoStudioFabricModule | null>(null)
  const [surfaceState, setSurfaceState] =
    useState<PhotoStudioSurfaceState>("idle")
  const [surfaceError, setSurfaceError] = useState<string | null>(null)

  const retrySurface = useCallback(() => {
    setSurfaceError(null)
    setSurfaceState("booting")
    setBootVersion((current) => current + 1)
  }, [])

  useEffect(() => {
    if (!canvasElement || !containerElement) {
      setSurfaceState("idle")
      return
    }

    let mounted = true
    let localCanvas: FabricCanvas | null = null

    setSurfaceState("booting")
    setSurfaceError(null)
    setCanvasInstance(null)

    async function bootCanvasSurface() {
      try {
        const fabricImport = (await import("fabric")) as PhotoStudioFabricModule
        if (!mounted) {
          return
        }

        if ("config" in fabricImport && fabricImport.config) {
          fabricImport.config.enableGLFiltering = false
        }
        if (
          "Canvas2dFilterBackend" in fabricImport &&
          "setFilterBackend" in fabricImport
        ) {
          fabricImport.setFilterBackend(
            new fabricImport.Canvas2dFilterBackend()
          )
        }

        const fabricObjectDefaults = fabricImport.BaseFabricObject
          .ownDefaults as typeof fabricImport.BaseFabricObject.ownDefaults & {
          originX?: "left" | "center" | "right"
          originY?: "top" | "center" | "bottom"
        }
        fabricObjectDefaults.originX = "left"
        fabricObjectDefaults.originY = "top"

        const fabricObjectPrototype = fabricImport.Object
          .prototype as typeof fabricImport.Object.prototype & {
          cornerColor?: string
          cornerStrokeColor?: string
          cornerStyle?: string
          borderColor?: string
          borderScaleFactor?: number
          transparentCorners?: boolean
          borderOpacityWhenMoving?: number
        }

        fabricObjectPrototype.set({
          cornerColor: "#ffffff",
          cornerStrokeColor: "#36c6b9",
          cornerStyle: "circle",
          borderColor: "#1aa99d",
          borderScaleFactor: 1.3,
          transparentCorners: false,
          borderOpacityWhenMoving: 1,
        })

        localCanvas = new fabricImport.Canvas(canvasElement ?? undefined, {
          preserveObjectStacking: true,
          controlsAboveOverlay: true,
          selection: true,
        })

        if (!mounted) {
          localCanvas.dispose()
          return
        }

        setFabricModule(fabricImport)
        setCanvasInstance(localCanvas)
        setSurfaceState("ready")
      } catch (error) {
        console.error(error)
        if (!mounted) {
          return
        }

        setCanvasInstance(null)
        setFabricModule(null)
        setSurfaceError(getErrorMessage(error))
        setSurfaceState("failed")
      }
    }

    void bootCanvasSurface()

    return () => {
      mounted = false
      localCanvas?.dispose()
      setCanvasInstance(null)
    }
  }, [bootVersion, canvasElement, containerElement])

  return {
    canvasInstance,
    fabricModule,
    surfaceState,
    surfaceError,
    retrySurface,
  }
}
