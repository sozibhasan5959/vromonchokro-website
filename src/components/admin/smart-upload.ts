'use client';
import { useCallback, useState } from 'react';
import { useAdmin, type MediaCfg } from './AdminProvider';

export type Uploaded = { id: number | null; path: string; mime: string };
const CHUNK = 20 * 1024 * 1024; // Cloudinary needs 5 MB+ chunks for large files; 20 MB keeps requests few.

function xhr(url: string, body: Document | XMLHttpRequestBodyInit, headers: Record<string, string>, onProgress?: (loaded: number) => void): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    if (onProgress) x.upload.onprogress = (e) => onProgress(e.loaded);
    x.onload = () => { let data: any = null; try { data = JSON.parse(x.responseText); } catch { data = { error: x.responseText.slice(0, 200) }; } resolve({ status: x.status, data }); };
    x.onerror = () => reject(new Error('Network error. Check the connection and try again.'));
    x.send(body);
  });
}

/** Browser → Cloudinary directly (unsigned preset). Large files go in chunks so even 250 MB videos work. */
async function toCloudinary(file: File, kind: 'image' | 'video', cfg: MediaCfg, onProgress: (p: number) => void) {
  const url = `https://api.cloudinary.com/v1_1/${cfg.cloud}/${kind}/upload`;
  const form = (blob: Blob) => { const f = new FormData(); f.append('file', blob, file.name); f.append('upload_preset', cfg.preset); return f; };
  if (file.size <= CHUNK) {
    const r = await xhr(url, form(file), {}, (l) => onProgress(l / file.size));
    if (r.status >= 300) throw new Error(r.data?.error?.message || 'Cloudinary refused the upload. Check the cloud name and upload preset in Settings > Media.');
    return r.data;
  }
  const id = `vc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let last: any = null;
  for (let start = 0; start < file.size; start += CHUNK) {
    const end = Math.min(file.size, start + CHUNK) - 1;
    const r = await xhr(url, form(file.slice(start, end + 1)), { 'X-Unique-Upload-Id': id, 'Content-Range': `bytes ${start}-${end}/${file.size}` }, (l) => onProgress((start + l) / file.size));
    if (r.status >= 300) throw new Error(r.data?.error?.message || 'Cloudinary refused the upload.');
    last = r.data;
  }
  return last;
}

/**
 * Uploads images and videos the way Settings > Media says: straight to Cloudinary (no load on this server)
 * or to this server (images are optimised; videos are streamed to disk). Reports progress 0-1.
 */
export function useSmartUpload() {
  const { api, toast, media, me } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const one = useCallback(async (file: File, done: number, total: number): Promise<Uploaded> => {
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
    const isImage = !isVideo && (file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif)$/i.test(file.name));
    if (!isVideo && !isImage) throw new Error(`${file.name}: only images (JPG, PNG, WebP, GIF) and videos (MP4, MOV, WebM) can be uploaded`);
    const step = (p: number) => setProgress((done + p) / total);
    if (isVideo && file.size > media.videoMaxMb * 1048576) throw new Error(`${file.name} is ${Math.round(file.size / 1048576)} MB. The limit is ${media.videoMaxMb} MB (Settings > Media). Upload it to YouTube and paste the link instead.`);
    if (media.useCloudinary) {
      const r = await toCloudinary(file, isVideo ? 'video' : 'image', media, step);
      const res = await api<{ item: Uploaded }>('/api/erp/media/link', { body: { url: r.secure_url, kind: isVideo ? 'video' : 'image', name: file.name, bytes: r.bytes, width: r.width, height: r.height } });
      return res.item;
    }
    if (isVideo) {
      const r = await xhr('/api/erp/media/video', file, { 'X-CSRF-Token': me.csrf, 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': 'application/octet-stream' }, (l) => step(l / file.size));
      if (r.status >= 300) throw new Error(r.data?.error || (r.status === 413 ? 'The file is too large for the server. Use Cloudinary or YouTube for big videos.' : 'Upload failed'));
      return r.data.item;
    }
    const form = new FormData();
    form.append('file', file);
    const res = await api<{ items: Uploaded[] }>('/api/erp/media', { form });
    step(1);
    return res.items[0];
  }, [api, media, me.csrf]);

  const upload = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return [] as Uploaded[];
    setBusy(true); setProgress(0);
    const out: Uploaded[] = [];
    try {
      for (let i = 0; i < list.length; i++) out.push(await one(list[i], i, list.length));
      toast(`${out.length} file${out.length > 1 ? 's' : ''} uploaded${media.useCloudinary ? ' to Cloudinary' : ''}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false); setProgress(null);
    }
    return out;
  }, [one, toast, media.useCloudinary]);

  const addLink = useCallback(async (url: string, kind?: 'image' | 'video') => {
    try {
      const res = await api<{ item: Uploaded }>('/api/erp/media/link', { body: { url, kind } });
      toast('Link added to the media library');
      return res.item;
    } catch (e) { toast((e as Error).message, 'error'); return null; }
  }, [api, toast]);

  return { upload, addLink, busy, progress, cloud: media.useCloudinary };
}
