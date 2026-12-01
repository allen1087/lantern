import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lantern } from './Lantern';

export function AuthLayout({
  children,
  title,
  description,
  footer,
}: {
  children: ReactNode;
  title: string;
  description?: string;
  footer?: ReactNode;
}) {
  return (
    <div className="relative z-10 min-h-screen overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(55% 55% at 22% 18%, rgba(245,185,66,0.16) 0%, rgba(224,138,30,0.06) 45%, transparent 72%), radial-gradient(40% 40% at 85% 90%, rgba(27,58,107,0.55) 0%, transparent 70%)',
        }}
      />
      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8">
        <section className="text-center lg:text-left">
          <Link to="/" className="inline-flex items-center gap-4" aria-label="LANTERN home">
            <Lantern streak={7} size={82} label="The LANTERN lantern, glowing" />
            <span>
              <span className="block font-display text-[2rem] leading-none tracking-[0.26em] sm:text-[2.4rem]">
                LANTERN
              </span>
              <span className="mt-2 block text-[10px] uppercase leading-relaxed tracking-[0.2em] muted sm:text-[11px]">
                Philosophical reflection
                <br />
                &amp; thesis repository
              </span>
            </span>
          </Link>

          <h1 className="mt-8 font-display text-2xl leading-snug sm:text-[2rem]">
            A quiet light for thinking,
            <br className="hidden sm:block" /> writing, and scholarly care.
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed muted lg:mx-0">
            The Philosophy Department of MSU-IIT gathers its reflective practice and its theses in one
            place — private journals, guided by six traditions, beside a repository of student work.
          </p>

          <blockquote
            className="mx-auto mt-8 max-w-md border-l-2 pl-4 text-left text-sm italic leading-relaxed lg:mx-0"
            style={{ borderColor: 'var(--gold)' }}
          >
            “The unexamined life is not worth living.”
            <footer className="mt-1 not-italic text-[11px] uppercase tracking-[0.14em] muted">
              Socrates, Apology 38a
            </footer>
          </blockquote>

          <p className="mt-8 text-[11px] leading-relaxed muted">
            Accounts are limited to MSU-IIT students and department faculty. Your journal stays in this
            browser; account and community data are stored on the department server.
          </p>
        </section>

        <section className="card glass-panel mx-auto w-full max-w-md p-5 sm:p-6" aria-labelledby="auth-heading">
          <p className="eyebrow mb-1">Philosophy Department · MSU-IIT</p>
          <h2 id="auth-heading" className="font-display text-xl">
            {title}
          </h2>
          {description && <p className="mt-1 text-xs leading-relaxed muted">{description}</p>}
          {children}
          {footer && (
            <div className="mt-5 border-t pt-3 text-[11px] leading-relaxed muted" style={{ borderColor: 'var(--border)' }}>
              {footer}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
