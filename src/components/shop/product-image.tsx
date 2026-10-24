import { cn } from "@/lib/utils";

/**
 * Product image with an honest placeholder label: images not marked as real photos carry a visible
 * "Temsilî görsel" tag. Plain <img> because sources may be local SVG placeholders or any https host;
 * next/image remote patterns can be introduced once real image hosting exists.
 */
export function ProductImage({
  src,
  alt,
  isPlaceholder,
  className,
  placeholderLabel,
}: {
  src: string;
  alt: string;
  isPlaceholder: boolean;
  className?: string;
  /** Translated label shown on placeholder images (required so the UI never hard-codes text). */
  placeholderLabel: string;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-surface", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className="size-full object-contain p-4" />
      {isPlaceholder ? (
        <span className="absolute bottom-2 left-2 rounded-md bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
          {placeholderLabel}
        </span>
      ) : null}
    </div>
  );
}
