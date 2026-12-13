import Image from 'next/image';
import { CImage } from './CImage';
import { cn } from '@/lib/cn';

type Props = { src?: string | null; alt: string; sizes: string; className?: string; priority?: boolean; imgClassName?: string };

/** Fills its (relatively positioned) parent. Shows a quiet branded placeholder when there is no image. */
export function Img({ src, alt, sizes, className, priority, imgClassName }: Props) {
  return (
    <div className={cn('relative overflow-hidden bg-sand-200', className)}>
      {src ? (
        <CImage src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn('object-cover', imgClassName)} />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-forest-800">
          <Image src="/brand/logo-white.png" alt="" width={90} height={38} className="opacity-40" />
        </div>
      )}
    </div>
  );
}
