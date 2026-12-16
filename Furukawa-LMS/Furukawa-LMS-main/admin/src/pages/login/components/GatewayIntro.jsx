import { useEffect, useState } from "react";
import plantPhotoUrl from "@/assets/images/furukawa-minda-plant.jpg";
import receptionPhotoUrl from "@/assets/images/fme-reception.jpg";
import useTranslate from "@/hooks/useTranslate.js";
import { cn } from "@/utils/classNames.js";

const FIGURES = [
  { src: plantPhotoUrl, caption: "login.photoCaption" },
  { src: receptionPhotoUrl, caption: "login.photoCaptionReception" },
];
const ROTATE_MS = 6500;

/** Highlights every "FME" in the (translated) headline in brand blue. */
function BrandedText({ text }) {
  return text.split(/(FME)/).map((part, i) =>
    part === "FME" ? (
      <span key={i} className="text-brand-text">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * Real FME photos shown as numbered drawing figures. They cross-fade on a
 * timer, which pauses while hovered and never runs for reduced motion.
 */
function FigurePlate() {
  const { t } = useTranslate();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % FIGURES.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <figure
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="hidden w-[244px] shrink-0 border border-auth-ink bg-auth-card p-1.5 xl:block"
    >
      <div className="relative h-[176px] overflow-hidden bg-auth-bg">
        {FIGURES.map((fig, i) => (
          <img
            key={fig.src}
            src={fig.src}
            alt=""
            decoding="async"
            className={cn(
              "absolute inset-0 block size-full object-cover saturate-[0.85] transition-opacity duration-700",
              i === index ? "opacity-100" : "opacity-0",
            )}
          />
        ))}
      </div>
      <figcaption className="auth-tracked flex items-center justify-between gap-2 px-0.5 pb-px pt-1.5 font-plex-mono text-[10px] uppercase tracking-[0.08em] text-auth-muted">
        <span className="shrink-0">Fig. 0{index + 1}</span>
        <span className="truncate">{t(FIGURES[index].caption)}</span>
        <span aria-hidden="true" className="flex shrink-0 gap-1">
          {FIGURES.map((fig, i) => (
            <span
              key={fig.src}
              className={cn("size-1.5 border border-auth-ink", i === index ? "bg-auth-ink" : "bg-transparent")}
            />
          ))}
        </span>
      </figcaption>
    </figure>
  );
}

/** Headline block: drawing tag, headline, lead and the photo plate. */
export default function GatewayIntro() {
  const { t } = useTranslate();

  return (
    <section aria-label={t("login.aboutLabel")} className="flex items-start justify-between gap-10">
      <div className="max-w-[560px]">
        <h2 className="auth-headline text-balance [word-break:auto-phrase] text-[30px] font-semibold leading-[1.08] tracking-[-0.025em] sm:text-[40px] xl:text-[54px] xl:leading-[1.04]">
          <BrandedText text={t("login.headline")} />
        </h2>
        <p className="mt-4 max-w-[440px] text-[15px] leading-relaxed text-auth-muted sm:text-base">
          {t("login.lead")}
        </p>
      </div>

      <FigurePlate />
    </section>
  );
}
