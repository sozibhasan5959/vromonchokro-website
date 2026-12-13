import 'server-only';

export type MediaConfig = { cloud: string; preset: string; useCloudinary: boolean; videoMaxMb: number };

/** Upload settings the ERP browser needs. Only public values: an unsigned upload preset is not a secret. */
export function mediaConfig(m: Record<string, unknown> | undefined): MediaConfig {
  const cloud = String(m?.cloudinary_cloud_name || '').trim();
  const preset = String(m?.cloudinary_upload_preset || '').trim();
  const ok = /^[a-z0-9_-]{2,60}$/i.test(cloud) && /^[a-z0-9_-]{2,80}$/i.test(preset);
  const mb = Math.min(300, Math.max(5, Number(m?.video_max_mb) || 100));
  return { cloud: ok ? cloud : '', preset: ok ? preset : '', useCloudinary: ok && m?.use_cloudinary === true, videoMaxMb: mb };
}
