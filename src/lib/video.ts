/**
 * Turns a video link from YouTube (incl. Shorts), Facebook (videos, reels, fb.watch), Instagram (reels, posts),
 * TikTok, Cloudinary or a direct .mp4/.webm file into something the site can play.
 * Pure function: safe on server and client.
 */
export type VideoPlatform = 'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'file';
export type VideoInfo = {
  platform: VideoPlatform;
  label: string;
  /** iframe src (autoplay when opened), or the file URL for platform "file". */
  embed: string;
  /** Link that opens the original post. */
  original: string;
  /** Thumbnail we can derive without an API call (YouTube and Cloudinary only). */
  thumb: string | null;
  vertical: boolean;
};

const LABEL: Record<VideoPlatform, string> = { youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', file: 'Video' };

export function parseVideo(raw: string | null | undefined): VideoInfo | null {
  const url = String(raw || '').trim();
  if (!url) return null;
  if (url.startsWith('/uploads/') || url.startsWith('/seed/')) return file(url);
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^(www|m|mobile|web)\./, '');

  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    const id = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0]
      : u.searchParams.get('v') || (/^\/(shorts|embed|live|v)\/([\w-]{6,})/.exec(u.pathname)?.[2] ?? '');
    if (!/^[\w-]{6,20}$/.test(id)) return null;
    const vertical = u.pathname.startsWith('/shorts/');
    return { platform: 'youtube', label: vertical ? 'YouTube Shorts' : 'YouTube', vertical,
      embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`,
      original: vertical ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
  }
  if (host === 'facebook.com' || host === 'fb.watch' || host === 'fb.com') {
    const vertical = /\/reel\//.test(u.pathname) || host === 'fb.watch';
    return { platform: 'facebook', label: vertical ? 'Facebook Reel' : 'Facebook', vertical,
      embed: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true&width=${vertical ? 360 : 1280}`,
      original: url, thumb: null };
  }
  if (host === 'instagram.com') {
    const m = /\/(reel|reels|p|tv)\/([\w-]+)/.exec(u.pathname);
    if (!m) return null;
    const kind = m[1] === 'p' ? 'p' : 'reel';
    return { platform: 'instagram', label: 'Instagram', vertical: true, embed: `https://www.instagram.com/${kind}/${m[2]}/embed/`, original: `https://www.instagram.com/${kind}/${m[2]}/`, thumb: null };
  }
  if (host === 'tiktok.com' || host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
    const id = /\/video\/(\d{8,25})/.exec(u.pathname)?.[1];
    return { platform: 'tiktok', label: 'TikTok', vertical: true,
      embed: id ? `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0` : '', original: url, thumb: null };
  }
  if (host.endsWith('cloudinary.com') || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u.pathname)) return file(url);
  return null;
}

function file(url: string): VideoInfo {
  // Cloudinary can render a poster frame from the video itself.
  const thumb = /res\.cloudinary\.com\/.+\/video\/upload\//.test(url) ? url.replace('/video/upload/', '/video/upload/so_1,f_jpg,w_960/').replace(/\.(mp4|webm|mov|m4v)(\?.*)?$/i, '.jpg') : null;
  return { platform: 'file', label: LABEL.file, embed: url, original: url, thumb, vertical: false };
}

export const platformLabel = (p: VideoPlatform) => LABEL[p];
