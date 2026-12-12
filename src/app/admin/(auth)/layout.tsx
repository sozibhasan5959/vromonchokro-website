import Image from 'next/image';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_520px]">
      <div className="relative hidden overflow-hidden bg-forest-900 lg:block">
        <Image src="/seed/bandarban-hill-tracts.webp" alt="" fill className="object-cover opacity-60" sizes="60vw" priority />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/30 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 text-white">
          <Image src="/brand/logo-white.png" alt="ভ্রমণচক্র" width={180} height={76} />
          <p className="mt-6 max-w-md text-lg text-white/80">Content, bookings and settings for vromonchokro.com.</p>
        </div>
      </div>
      <div className="flex items-center justify-center bg-paper px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 inline-flex rounded-lg bg-forest-900 px-4 py-3 lg:hidden"><Image src="/brand/logo-white.png" alt="ভ্রমণচক্র" width={120} height={51} /></div>
          {children}
        </div>
      </div>
    </main>
  );
}
