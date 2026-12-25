import type { SiteId } from './store';

export function SiteIcon({ site, size = 20 }: { site: SiteId; size?: number }) {
  const art = {
    start: <><rect width="24" height="24" rx="6" fill="#5b655f" /><circle cx="12" cy="12" r="6" fill="none" stroke="#faf8f3" strokeWidth="1.8" /><path d="M6 12h12M12 6c3 3.5 3 8.500 0 12-3-3.500-3-8.500 0-12" fill="none" stroke="#faf8f3" strokeWidth="1.6" /></>,
    freelancehub: <><rect width="24" height="24" rx="6" fill="#2b4bd8" /><path d="M7 18V6h10M7 12h7" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /><circle cx="17.500" cy="16.500" r="2" fill="#ffc94a" /></>,
    tradex: <><rect width="24" height="24" rx="6" fill="#0c1214" /><path d="M5 17l5-6 3 3 6-8" stroke="#2fae9f" strokeWidth="2.600" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M5 7l3 3" stroke="#ee6a4c" strokeWidth="2.600" strokeLinecap="round" /></>,
    shopforge: <><rect width="24" height="24" rx="6" fill="#5c2444" /><path d="M6 9h12l-1 9H7z" fill="#f6b48a" /><path d="M9 10V8a3 3 0 0 1 6 0v2" stroke="#fff4ea" strokeWidth="1.700" fill="none" /></>,
    voltkauf: <><rect width="24" height="24" rx="6" fill="#ffd21f" /><path d="M13.500 3.500L6 13.500h5l-1 7 8-10.500h-5z" fill="#111" /></>,
  }[site];
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">{art}</svg>;
}
