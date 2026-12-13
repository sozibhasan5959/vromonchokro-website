'use client';
import Image, { type ImageLoaderProps, type ImageProps } from 'next/image';

const isCloudinary = (s: string) => /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(s);

/** Cloudinary resizes and converts images on its own CDN, so our server does no image work for them. */
function cloudinaryLoader({ src, width, quality }: ImageLoaderProps) {
  return src.replace('/image/upload/', `/image/upload/f_auto,q_${quality || 'auto'},c_limit,w_${width}/`);
}

/**
 * next/image with the right loader per source: local files use the built-in optimiser, Cloudinary
 * images use Cloudinary transformations, any other https link is loaded as is.
 */
export function CImage(props: ImageProps) {
  const src = typeof props.src === 'string' ? props.src : '';
  if (src && isCloudinary(src)) return <Image {...props} loader={cloudinaryLoader} />;
  if (/^https?:\/\//.test(src)) return <Image {...props} unoptimized />;
  return <Image {...props} />;
}
