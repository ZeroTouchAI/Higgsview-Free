'use client';
import type React from 'react';
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import fallback from './projects.json';

import { VERSION as APP_VERSION } from './AccountMenu';

// Shared style: https://github.com/ZeroTouchAI/More-from-the-makers (change it there first, then copy it here).
// The list is read live from that repo, so a new project shows up without a deploy. The copy in this
// project (projects.json) is what visitors see if GitHub can't be reached.
const SOURCE = 'higgsview'; // this project's id in projects.json; it is left out of its own list
const LIST_URL = 'https://raw.githubusercontent.com/ZeroTouchAI/More-from-the-makers/main/projects.json';

type Project = { id: string; name: string; url: string; about: string };
const usable = (list: unknown) => (Array.isArray(list) ? (list as Project[]) : []).filter(p => p?.id && p.id !== SOURCE && p.name && /^https:\/\//.test(p.url));
let live: Promise<Project[]> | null = null; // one request per visit, shared by every footer
function useProjects() {
  const [list, setList] = useState(() => usable(fallback));
  useEffect(() => {
    let on = true;
    live = live || fetch(LIST_URL).then(r => (r.ok ? r.json() : [])).then(usable).catch(() => []);
    live.then(l => { if (on && l.length) setList(l); });
    return () => { on = false; };
  }, []);
  return list;
}

const linkStyle = { textDecoration: 'none', color: 'inherit', lineHeight: 1.4, display: 'block' };

/**
 * The whole footer, on one line: Powered by ZeroTouchAI.com, the version, and "More from the makers ▴".
 * The project list is hidden until someone clicks the arrow, then it pops up over the page.
 * This is the only design. Never print the list open on the page.
 */
export function MakersFooter({ color = '#6b6489', link = '#7c72aa', size = 12 }) {
  const projects = useProjects();
  const [place, setPlace] = useState<React.CSSProperties | null>(null); // where the pop-up goes; null = closed
  useEffect(() => {
    if (!place) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlace(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [place]);
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (place) { setPlace(null); return; }
    const r = e.currentTarget.getBoundingClientRect(), below = window.innerHeight - r.bottom;
    // Above the arrow, or under it when the footer sits near the top of the screen.
    setPlace(r.top >= below ? { bottom: below + r.height + 12, maxHeight: r.top - 24 } : { top: r.bottom + 12, maxHeight: below - 24 });
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px 16px', flexWrap: 'wrap', fontSize: size, color }}>
      <span>
        Powered by{' '}
        <a href="https://www.zerotouchai.com" target="_blank" rel="noreferrer" style={{ color: link, fontWeight: 600, textDecoration: 'none' }}>ZeroTouchAI.com</a>
        <span style={{ marginLeft: 8, padding: '1px 7px', borderRadius: 999, background: 'rgba(255,255,255,0.08)', fontSize: size - 1 }}>v{APP_VERSION}</span>
      </span>
      <button type="button" onClick={toggle} aria-expanded={!!place}
        style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: link, fontSize: size, fontWeight: 600, fontFamily: 'inherit' }}>
        More from the makers {place ? '▾' : '▴'}
      </button>
      {place && createPortal(
        <div role="dialog" aria-label="More from the makers"
          style={{ position: 'fixed', left: 16, right: 16, ...place, zIndex: 1000, boxSizing: 'border-box', maxWidth: 980, overflowY: 'auto', margin: '0 auto', padding: '16px 18px', borderRadius: 14, background: 'rgba(8,9,22,0.97)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 20px 60px rgba(0,0,0,0.5)', color: '#a7a1c8', fontSize: 12, textAlign: 'left' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <b style={{ color: '#fff' }}>More from the makers</b>
            <button type="button" onClick={() => setPlace(null)} aria-label="Close" style={{ background: 'none', border: 0, color: '#fff', cursor: 'pointer', fontSize: 16 }}>✕</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '10px 22px' }}>
            {projects.map(({ id, name, url, about }) => (
              <a key={id} href={`${url}?utm_source=${SOURCE}&utm_medium=referral`} target="_blank" rel="noreferrer" style={linkStyle}>
                <b style={{ display: 'block', color: '#9d97be', textDecoration: 'underline', textUnderlineOffset: 2 }}>{name}</b>
                <span style={{ display: 'block', fontSize: 11, opacity: 0.85 }}>{about}</span>
              </a>
            ))}
          </div>
        </div>, document.body)}
    </span>
  );
}
