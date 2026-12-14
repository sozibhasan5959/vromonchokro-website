'use client';

import { useEffect, useRef, useState } from 'react';
import { DEV } from './profile';
import './developer-credit.css';

const icon = {
  phone: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>,
  mail: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>,
  wa: <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15l-1.4 5 5.1-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3z" /></svg>,
  fb: <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M14 8V6.5c0-.8.2-1.2 1.4-1.2H17V2.2A21 21 0 0 0 14.6 2C12.2 2 10.6 3.5 10.6 6.1V8H8v3.4h2.6V22H14V11.4h2.6L17 8z" /></svg>,
  web: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>,
};

/** "Developed with ♥ by Sozib Hasan" in the footer; opens the developer profile. */
export function DeveloperCredit() {
  const ref = useRef<HTMLDialogElement>(null);
  const [photo, setPhoto] = useState(true);
  const year = new Date().getFullYear();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => { document.documentElement.style.overflow = ''; };
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, []);
  const open = () => { ref.current?.showModal(); document.documentElement.style.overflow = 'hidden'; };
  const close = () => ref.current?.close();

  return (
    <div className="shdev" style={{ display: 'inline-block' }}>
      <button type="button" className="shdev-trigger" onClick={open} aria-haspopup="dialog" data-testid="dev-credit">
        Developed with <span className="shdev-heart" aria-hidden>♥</span><span className="sr-only">love</span> by <b>{DEV.name}</b>
      </button>
      <dialog ref={ref} className="shdev-dialog" aria-label={`${DEV.name}, developer profile`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="shdev-scroll">
          <header className="shdev-head">
            <button type="button" className="shdev-close" aria-label="Close" onClick={close}>×</button>
            <div className="shdev-top">
              <span className="shdev-brand"><span className="shdev-mono">SH</span><span>DEVELOPER PROFILE</span></span>
              <span className="shdev-status"><span className="shdev-dot" />Available for projects</span>
            </div>
            <p className="shdev-tag">BUILDING DIGITAL FUTURES<small>DEVELOP · INNOVATE · GROW</small></p>
          </header>
          <div className="shdev-body">
            <div className="shdev-id">
              <div className="shdev-avatar">
                {/* eslint-disable-next-line @next/next/no-img-element -- external photo, shown only when the popup opens */}
                {photo ? <img src={DEV.photo} alt={DEV.name} loading="lazy" decoding="async" onError={() => setPhoto(false)} /> : <span aria-hidden>SH</span>}
                <i className="shdev-verified" aria-hidden>✓</i>
              </div>
              <div className="shdev-who">
                <span className="shdev-role">● {DEV.role}</span>
                <h2 className="shdev-name">{DEV.name}</h2>
                <p className="shdev-sub">{DEV.title}</p>
                <div className="shdev-loc">📍 {DEV.location}</div>
              </div>
            </div>
            <p className="shdev-intro">{DEV.intro}</p>
            <div className="shdev-stats">{DEV.stats.map(([n, l]) => <div key={l} className="shdev-stat"><strong>{n}</strong><span>{l}</span></div>)}</div>
            <h3 className="shdev-h">TECHNICAL EXPERTISE</h3>
            <ul className="shdev-chips">{DEV.skills.map((s) => <li key={s}>{s}</li>)}</ul>
            <h3 className="shdev-h">WHAT I BUILD</h3>
            <ul className="shdev-services">{DEV.services.map(([i, t, d]) => <li key={t}><span className="shdev-ico" aria-hidden>{i}</span><span><b>{t}</b><small>{d}</small></span></li>)}</ul>
            <h3 className="shdev-h">LET&apos;S CONNECT</h3>
            <div className="shdev-cta">
              <a className="shdev-btn wa" href={DEV.whatsapp} target="_blank" rel="noopener noreferrer">{icon.wa}Chat on WhatsApp</a>
              <a className="shdev-btn" href={`tel:${DEV.phone}`}>{icon.phone}Call me</a>
              <a className="shdev-btn" href={`mailto:${DEV.email}`}>{icon.mail}Email me</a>
              <a className="shdev-btn" href={DEV.facebook} target="_blank" rel="noopener noreferrer">{icon.fb}Facebook</a>
              <a className="shdev-btn" href={DEV.portfolio} target="_blank" rel="noopener">{icon.web}Portfolio ↗</a>
            </div>
            <div className="shdev-foot"><span>© {year} {DEV.name}</span><span>Designed with care ♥</span></div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
