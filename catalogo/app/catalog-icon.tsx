import type { SVGProps } from "react"

/** Small local icon set: keeps the standalone catalog free of extra dependencies. */
export function CatalogIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: "search" | "bag" | "plus" | "close" | "check" | "photo" | "care" | "relief" | "skin" | "category" }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    {name === "search" && <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>}
    {name === "bag" && <><path d="M5 7h14l1 14H4L5 7Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>}
    {name === "plus" && <path d="M12 5v14M5 12h14" />}
    {name === "close" && <path d="m6 6 12 12M18 6 6 18" />}
    {name === "check" && <path d="m5 12 4 4L19 6" />}
    {name === "photo" && <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="8.5" cy="9" r="1.25" /><path d="m4 17 4-3 3 2 4.5-5 4.5 4" /></>}
    {name === "care" && <><rect x="7" y="10" width="10" height="11" rx="2.5" /><path d="M10 10V7h4v3m-2-3V4h5m-7 11h4m-2-2v4" /></>}
    {name === "relief" && <><path d="M5 19a4.5 4.5 0 0 1 0-6.4l7.6-7.6a4.5 4.5 0 0 1 6.4 6.4L11.4 19A4.5 4.5 0 0 1 5 19Z" /><path d="m9 9 6 6m-5.7-2.5L7 15" /></>}
    {name === "skin" && <><path d="M16.5 14.5c0 3.6-2.6 6.5-6 6.5s-6-2.9-6-6.5C4.5 11 8.7 7.2 10.5 4c1.8 3.2 6 7 6 10.5Z" /><path d="M7.5 15c0 1.8 1.4 3 3 3M18.5 4v5M16 6.5h5" /></>}
    {name === "category" && <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8m-4-4h8" /></>}
  </svg>
}
