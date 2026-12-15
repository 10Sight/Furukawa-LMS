import { useEffect, useState } from "react";

// App language code -> locale for date/time formatting.
const LOCALES = { en: "en-IN", hi: "hi-IN", ja: "ja-JP", zh: "zh-CN", ru: "ru-RU" };

/** Mono date + time readout, ticking on the minute, formatted for the language. */
export default function LiveClock({ language }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let interval;
    const timeout = setTimeout(() => {
      setNow(new Date());
      interval = setInterval(() => setNow(new Date()), 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);

  const locale = LOCALES[language] ?? language;
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(now);
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);

  return (
    <time
      dateTime={now.toISOString()}
      className="auth-tracked flex items-baseline gap-3.5 font-plex-mono text-[12px] uppercase tracking-[0.06em] text-auth-muted tabular-nums"
    >
      <span>{date}</span>
      <span className="font-semibold text-auth-fg">{time}</span>
    </time>
  );
}
