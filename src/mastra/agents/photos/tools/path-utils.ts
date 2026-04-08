import { resolveOutputFolder as resolveTurnOutputFolder } from "../../../workspace/context"

export function normalizeOutputFolder(
  outputFolder: string | undefined,
  defaultFolder: string,
  context?: { requestContext?: { get: (key: string) => unknown } }
): string {
  return resolveTurnOutputFolder(context, outputFolder, defaultFolder)
}

export function buildOutputPath(folder: string, fileName: string): string {
  return folder ? `${folder}/${fileName}` : fileName
}
