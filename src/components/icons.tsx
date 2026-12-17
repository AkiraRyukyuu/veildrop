import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { className?: string };

/** VeilDrop mark: a geometric shield sealing a prize envelope. */
export function VeilMark({ className, ...p }: P) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden {...p}>
      <defs>
        <linearGradient id="vdg" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EE7B7" />
          <stop offset="0.55" stopColor="#22D3EE" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <path d="M20 2.5 34.5 8v11.2c0 8.6-5.9 15.4-14.5 18.3C11.4 34.6 5.5 27.8 5.5 19.2V8L20 2.5Z" fill="url(#vdg)" />
      <path d="M20 4.9 32.4 9.6v9.6c0 7.5-5.1 13.4-12.4 16.1-7.3-2.7-12.4-8.6-12.4-16.1V9.6L20 4.9Z" fill="#05070B" fillOpacity="0.82" />
      <rect x="11.5" y="14.5" width="17" height="12" rx="2" stroke="url(#vdg)" strokeWidth="1.8" />
      <path d="m12.2 15.6 7.8 6 7.8-6" stroke="url(#vdg)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="21.6" r="1.6" fill="#F3BA2F" />
    </svg>
  );
}

const base = (className?: string) => ({ className: className ?? "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true });

export const IconShield = ({ className }: P) => <svg {...base(className)}><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>;
export const IconEnvelope = ({ className }: P) => <svg {...base(className)}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>;
export const IconLink = ({ className }: P) => <svg {...base(className)}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>;
export const IconCopy = ({ className }: P) => <svg {...base(className)}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>;
export const IconCheck = ({ className }: P) => <svg {...base(className)}><path d="m5 12 4.5 4.5L19 7" /></svg>;
export const IconEye = ({ className }: P) => <svg {...base(className)}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
export const IconEyeOff = ({ className }: P) => <svg {...base(className)}><path d="M3 3l18 18" /><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
export const IconLock = ({ className }: P) => <svg {...base(className)}><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>;
export const IconWallet = ({ className }: P) => <svg {...base(className)}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v4" /><rect x="4" y="7.5" width="16" height="11.5" rx="2.5" /><circle cx="16" cy="13.3" r="1.2" fill="currentColor" /></svg>;
export const IconArrowRight = ({ className }: P) => <svg {...base(className)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const IconExternal = ({ className }: P) => <svg {...base(className)}><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></svg>;
export const IconAlert = ({ className }: P) => <svg {...base(className)}><path d="M12 4 2.8 19.5h18.4L12 4Z" /><path d="M12 10v4M12 17h.01" /></svg>;
export const IconSpark = ({ className }: P) => <svg {...base(className)}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>;
export const IconDownload = ({ className }: P) => <svg {...base(className)}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>;
export const IconUpload = ({ className }: P) => <svg {...base(className)}><path d="M12 20V9M7 14l5-5 5 5M5 4h14" /></svg>;
export const IconRefresh = ({ className }: P) => <svg {...base(className)}><path d="M20 11a8 8 0 0 0-14.8-3.6M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.8 3.6M20 20v-4h-4" /></svg>;
export const IconPlus = ({ className }: P) => <svg {...base(className)}><path d="M12 5v14M5 12h14" /></svg>;
export const IconX = ({ className }: P) => <svg {...base(className)}><path d="M6 6l12 12M18 6 6 18" /></svg>;
export const IconCube = ({ className }: P) => <svg {...base(className)}><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></svg>;
export const IconGift = ({ className }: P) => <svg {...base(className)}><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12" /><path d="M12 8C10.5 5 7 4.6 7 6.8 7 8 9 8 12 8Zm0 0c1.5-3 5-3.4 5-1.2C17 8 15 8 12 8Z" /></svg>;
