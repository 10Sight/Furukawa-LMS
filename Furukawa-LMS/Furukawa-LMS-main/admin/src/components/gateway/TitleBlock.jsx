/**
 * Engineering-drawing title block for the corner of a harness drawing.
 * Field names stay as drawing codes (like CN-01); the title is translated
 * by the caller. No revision field: the app has no real version.
 */
export default function TitleBlock({ title, number, sheet }) {
  const cell = "border-auth-ink px-2 py-1";
  const key = "block text-[9px] text-auth-muted";

  return (
    <dl
      aria-hidden="true"
      className="auth-tracked grid w-[248px] grid-cols-3 border-[1.5px] border-auth-ink bg-auth-card font-plex-mono text-[11px] uppercase tracking-[0.08em] text-auth-fg"
    >
      <div className={`${cell} col-span-3 border-b`}>
        <dt className={key}>Title</dt>
        <dd className="truncate font-semibold">{title}</dd>
      </div>
      <div className={`${cell} col-span-2 border-b border-r`}>
        <dt className={key}>Dwg no.</dt>
        <dd>{number}</dd>
      </div>
      <div className={`${cell} border-b`}>
        <dt className={key}>Sheet</dt>
        <dd>{sheet}</dd>
      </div>
      <div className={`${cell} col-span-2 border-r`}>
        <dt className={key}>Drawn</dt>
        <dd>FME IT</dd>
      </div>
      <div className={cell}>
        <dt className={key}>Scale</dt>
        <dd>NTS</dd>
      </div>
    </dl>
  );
}
