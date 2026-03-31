/**
 * Fetch wrapper for the audio-video microservice.
 * Injects the shared secret header automatically.
 *
 * @param path - e.g. "/users/user_abc/project-uuid/convert-audio"
 */
export function audioServiceFetch(path: string, init?: RequestInit) {
  const baseUrl = process.env.AUDIO_VIDEO_SERVICE_URL;
  const secret = process.env.INTERNAL_SECRET;

  if (!baseUrl) throw new Error("AUDIO_VIDEO_SERVICE_URL is not set");
  if (!secret) throw new Error("INTERNAL_SECRET is not set");

  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string>),
      "x-internal-secret": secret,
    },
  });
}
