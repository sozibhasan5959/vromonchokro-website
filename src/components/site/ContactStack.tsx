import { Phone } from 'lucide-react';
import { AssistantChat, type AssistantLabels } from './AssistantChat';

type Assistant = { name: string; greeting: string; suggestions: string[]; locale: 'bn' | 'en'; labels: AssistantLabels };

/** Floating contact buttons: AI assistant (when set up), hotline, Messenger (only when a Facebook page is set) and WhatsApp. */
export function ContactStack({ phone, whatsapp, facebook, labels, assistant }: { phone: string; whatsapp: string; facebook?: string; labels: { call: string; messenger: string; whatsapp: string; online: string }; assistant?: Assistant | null }) {
  const fbSlug = facebook?.match(/facebook\.com\/(?!profile\.php)([A-Za-z0-9.\-]+)\/?$/)?.[1];
  const pill = 'group flex items-center gap-0 rounded-full bg-white p-1.5 lg:hover:gap-3 lg:hover:pl-4 text-sm font-semibold text-forest-950 shadow-[0_10px_30px_-10px_rgb(7_31_23/0.5)] ring-1 ring-black/5 transition-transform hover:-translate-x-0.5';
  const label = 'hidden max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 lg:inline-block lg:group-hover:max-w-60 lg:group-hover:opacity-100 lg:group-focus-visible:max-w-60 lg:group-focus-visible:opacity-100';
  return (
    <div className="fixed bottom-5 right-4 z-40 flex flex-col items-end gap-2.5 max-lg:bottom-20">
      {assistant ? <AssistantChat {...assistant} whatsapp={whatsapp} pillClass={pill} labelClass={label} /> : null}
      {phone ? (
        <a href={`tel:+88${phone}`} className={`${pill} max-sm:hidden`} aria-label={`${labels.call}: ${phone}`}>
          <span className={label}>{labels.call}: {phone}</span>
          <span className="grid size-10 place-items-center rounded-full bg-forest-800 text-white"><Phone aria-hidden className="size-[1.1rem]" /></span>
        </a>
      ) : null}
      {fbSlug ? (
        <a href={`https://m.me/${fbSlug}`} target="_blank" rel="noopener noreferrer" className={`${pill} max-sm:hidden`} aria-label={labels.messenger}>
          <span className={label}>{labels.messenger}</span>
          <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-[#0a7cff] to-[#a033ff] text-white">
            <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current"><path d="M12 2C6.4 2 2 6.1 2 11.6c0 2.9 1.2 5.4 3.2 7.1v3.3l3-1.7c.9.3 1.8.4 2.8.4 5.6 0 10-4.1 10-9.6S17.6 2 12 2zm1 12.9-2.6-2.7-5 2.7 5.5-5.8 2.6 2.7 4.9-2.7-5.4 5.8z" /></svg>
          </span>
        </a>
      ) : null}
      {whatsapp ? (
        <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-0 rounded-full bg-[#1fa855] p-1.5 text-white shadow-lg ring-4 ring-white/70 transition-all lg:hover:gap-3 lg:hover:pl-5" aria-label={labels.whatsapp}>
          <span className="hidden max-w-0 flex-col overflow-hidden whitespace-nowrap leading-tight opacity-0 transition-all duration-300 lg:flex lg:group-hover:max-w-60 lg:group-hover:opacity-100"><span className="text-[0.65rem] font-semibold uppercase tracking-wider text-white/80">{labels.online}</span><span className="text-sm font-bold">{labels.whatsapp}</span></span>
          <span className="grid size-11 place-items-center rounded-full bg-white text-[#1fa855]">
            <svg aria-hidden viewBox="0 0 32 32" className="size-6 fill-current"><path d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.6l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.3 10.3 0 0 1-1.7-5.8C5.1 10 10 5.2 16 5.2S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6.3-.5c.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.2 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z" /></svg>
          </span>
        </a>
      ) : null}
    </div>
  );
}
