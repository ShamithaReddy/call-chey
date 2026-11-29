// Demo presentation: on a laptop the app runs inside a phone frame, with a panel beside it
// that shows what the app understood and what's happening on every call.
// On a real phone (or ?noframe) the app is shown full screen with no frame.
import React, { useEffect, useRef, useState } from 'react';

function shouldFrame() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.has('noframe')) return false;
  if (params.has('frame')) return true;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  return window.innerWidth >= 980 && !standalone;
}

export function useFramed() {
  const [framed, setFramed] = useState(shouldFrame);
  useEffect(() => {
    const onResize = () => setFramed(shouldFrame());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return framed;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false });
}

function StatusBar() {
  const time = useClock();
  return (
    <div className="sb" aria-hidden="true">
      <span>{time}</span>
      <span className="sb-r">
        <svg width="16" height="12" viewBox="0 0 16 12"><path d="M1 11h2V8H1zm4 0h2V6H5zm4 0h2V3H9zm4 0h2V0h-2z" /></svg>
        <svg width="15" height="12" viewBox="0 0 16 12"><path d="M8 11.5 0 3.3a11.3 11.3 0 0 1 16 0z" /></svg>
        <svg width="22" height="12" viewBox="0 0 24 12"><rect x="0.5" y="0.5" width="20" height="11" rx="3" fill="none" stroke="currentColor" /><rect x="2" y="2" width="15" height="8" rx="1.5" /><rect x="21.5" y="4" width="2" height="4" rx="1" /></svg>
      </span>
    </div>
  );
}

/** Scales the phone down on short laptop screens so the whole device is always visible. */
function useDeviceScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 48) / 820));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return scale;
}

export function Shell({ framed, panel, children }) {
  const scale = useDeviceScale();
  const scrollRef = useRef(null);
  if (!framed) return children;
  return (
    <div className="demo">
      <div className="stage">
        <div className="device-wrap" style={{ height: 820 * scale, width: 380 * scale }}>
          <div className="device" style={{ transform: `scale(${scale})` }}>
            <div className="pscreen">
              <StatusBar />
              <div className="cam" />
              <div className="screen-scroll" ref={scrollRef}>
                {children}
              </div>
            </div>
          </div>
        </div>
      </div>
      <aside className="panel" aria-label="Demo panel">{panel}</aside>
    </div>
  );
}
