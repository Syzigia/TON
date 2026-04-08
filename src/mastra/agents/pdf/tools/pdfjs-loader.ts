let pdfJsPromise: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null =
  null

export function loadPdfJs() {
  if (!pdfJsPromise) {
    // Use a static literal so Turbopack/Next can resolve the module.
    pdfJsPromise = import("pdfjs-dist/legacy/build/pdf.mjs")
  }

  return pdfJsPromise
}
