import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { getSettings } from '@/lib/repos/content';
import { mediaConfig } from '@/lib/server/media-config';
import { saveVideoStream } from '@/lib/server/video-upload';

export const runtime = 'nodejs';

/** Upload a video to this server. The file is the raw request body (streamed to disk, never buffered). */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageContent);
    const { videoMaxMb } = mediaConfig((await getSettings()).media);
    const declared = Number(req.headers.get('content-length') || 0);
    if (declared > videoMaxMb * 1048576) throw new HttpError(413, `The video is larger than ${videoMaxMb} MB. Upload it to YouTube or Cloudinary and paste the link instead.`);
    const name = decodeURIComponent(req.headers.get('x-file-name') || 'video.mp4').slice(0, 200);
    const item = await saveVideoStream(req.body, { name, maxBytes: videoMaxMb * 1048576, folder: 'videos', userId: user.id });
    await logActivity(user.id, 'upload', 'media', String(item.id), { video: true, bytes: item.size_bytes });
    return json({ item }, 201);
  });
}
