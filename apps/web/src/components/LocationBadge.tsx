import { Fragment } from "react";
import { locationSegments } from "@kaagaz/shared";

export function LocationBadge({ location, size = "lg" }: { location: string; size?: "lg" | "md" }) {
  const segments = locationSegments(location);
  const parts = segments.length > 0 ? segments : [location];
  const text = size === "lg" ? "text-2xl sm:text-3xl px-4 py-3" : "text-xl sm:text-2xl px-3 py-2";
  return (
    <p
      data-testid="location-badge"
      className={`inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-sm bg-ink font-bold uppercase leading-snug tracking-wider text-paper shadow-[inset_0_-4px_0_0_rgb(246_240_227/0.18),3px_3px_0_0_#e0531f] ${text}`}
    >
      <span className="sr-only">Jagah: </span>
      {parts.map((seg, i) => (
        <Fragment key={`${i}-${seg}`}>
          {i > 0 && (
            <span aria-hidden="true" className="text-accent-tint">
              ›
            </span>
          )}
          <span className="break-words">{seg}</span>
        </Fragment>
      ))}
    </p>
  );
}
