/** Low-contrast drifting colour fields behind the app's glass surfaces. */
export function Ambient() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div
        className="ambient-blob"
        style={{
          width: '52vw',
          height: '52vw',
          left: '-14vw',
          top: '-18vw',
          background: 'var(--blob-navy)',
          animationDelay: '-6s',
        }}
      />
      <div
        className="ambient-blob"
        style={{
          width: '38vw',
          height: '38vw',
          right: '-10vw',
          top: '8vh',
          background: 'var(--blob-gold)',
          animationDelay: '-14s',
        }}
      />
      <div
        className="ambient-blob"
        style={{
          width: '44vw',
          height: '44vw',
          left: '22vw',
          bottom: '-24vw',
          background: 'var(--blob-amber)',
          animationDelay: '-2s',
        }}
      />
    </div>
  );
}