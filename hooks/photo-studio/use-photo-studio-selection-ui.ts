import { useMemo } from "react"

type UsePhotoStudioSelectionUiProps = {
  selectedCount: number
}

export function usePhotoStudioSelectionUi({
  selectedCount,
}: UsePhotoStudioSelectionUiProps) {
  return useMemo(
    () => ({
      isContextToolbarVisible: selectedCount > 0,
    }),
    [selectedCount]
  )
}
