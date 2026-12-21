"use client";

import { AppWindow, DownloadSimple, GithubLogo } from "@phosphor-icons/react";
import { useState, type PropsWithChildren } from "react";
import { PERSONAS } from "@/lib/room/personas";

/** Custom PRMPTR ear logo (inline SVG). */
function Logo({ className = "", size = 22, bold = false }: { className?: string; size?: number; bold?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true">
      <path fill="currentColor" {...(bold ? { stroke: "currentColor", strokeWidth: "0.5", strokeLinejoin: "round" } : {})} d="m5 13q0 0.4 0.3 0.7 0.3 0.3 0.7 0.3 0.4 0 0.7-0.3 0.3-0.3 0.3-0.7c0-2.4 0.9-4.7 2.6-6.4 1.7-1.7 4-2.6 6.4-2.6 2.4 0 4.7 0.9 6.4 2.6 1.7 1.7 2.6 4 2.6 6.4 0 3.3-1.1 4.4-2.2 5.5-1.1 1-2.3 2.2-2.3 5q0 0.9-0.3 1.7-0.4 0.8-1 1.5-0.7 0.6-1.5 1-0.8 0.3-1.7 0.3c-1.3 0-2.3-0.5-3.2-1.6q-0.3-0.4-0.7-0.4-0.4 0-0.7 0.2-0.4 0.3-0.4 0.7 0 0.4 0.2 0.7 2 2.4 4.8 2.4 1.3 0 2.5-0.5 1.2-0.5 2.1-1.4 0.9-0.9 1.4-2.1 0.5-1.2 0.5-2.5c0-2 0.7-2.7 1.7-3.6 1.2-1.2 2.8-2.7 2.8-6.9 0-2.9-1.2-5.7-3.2-7.8-2.1-2-4.9-3.2-7.8-3.2-2.9 0-5.7 1.2-7.8 3.2-2 2.1-3.2 4.9-3.2 7.8zm4.8 7.1q0.1-0.1 0.3-0.1 0.2 0 0.4 0 0.2 0.1 0.4 0.2 0.1 0.1 0.2 0.3 0.2 0.3 0.5 0.4 0.3 0.2 0.7 0.1 0.3-0.1 0.5-0.4 0.2-0.3 0.2-0.6c0-1.2-0.6-2-1.3-2.9-0.8-1.1-1.7-2.3-1.7-4.1 0-1.6 0.6-3.1 1.8-4.2 1.1-1.2 2.6-1.8 4.2-1.8 1.6 0 3.1 0.6 4.2 1.8 1.2 1.1 1.8 2.6 1.8 4.2q0 0.4-0.3 0.7-0.3 0.3-0.7 0.3-0.4 0-0.7-0.3-0.3-0.3-0.3-0.7c0-1.1-0.4-2.1-1.2-2.8-0.7-0.8-1.7-1.2-2.8-1.2-1.1 0-2.1 0.4-2.8 1.2-0.8 0.7-1.2 1.7-1.2 2.8 0 1.2 0.6 2 1.3 2.9 0.8 1.1 1.7 2.3 1.7 4.1 0 0.7-0.2 1.3-0.6 1.8-0.4 0.5-1 0.9-1.6 1.1-0.7 0.2-1.3 0.1-1.9-0.1-0.7-0.3-1.2-0.7-1.5-1.3q-0.1-0.2-0.1-0.4 0-0.2 0-0.4 0.1-0.1 0.2-0.3 0.1-0.2 0.3-0.3zm10-11.7c1.2 1 2 2.4 2.2 4 0.1 1.6-0.3 3.2-1.3 4.4-1 1.2-2.5 2-4.1 2.2-1.5 0.2-3.1-0.3-4.4-1.3q-0.3-0.3-0.3-0.7-0.1-0.4 0.2-0.7 0.2-0.3 0.7-0.4c0.2 0 0.5 0 0.7 0.2 0.4 0.5 1.9 1 2.9 0.9 1.1-0.1 2-0.6 2.7-1.4 0.7-0.9 1-1.9 0.9-3-0.1-1-0.7-2-1.5-2.7-0.9-0.7-1.3-0.9-2.4-0.9" />
    </svg>
  );
}

const REPO_URL = "https://github.com/thomaslittle/prmptr";
const DOWNLOAD_URL = `${REPO_URL}/releases/latest`;

const team = [
  { name: "Ears", job: "Works out who said what. Says so when it can't tell." },
  { name: "Gut", job: "Reads what they meant, and how it probably landed on you." },
  { name: "Memory", job: "Remembers that Danny did the garden." },
  { name: "Clock", job: "Tells you when to talk and when to shut up." },
  { name: "Mouth", job: "Finds the words. Yours, swearing and all." },
];

// From src-tauri/tests/real_voices.rs. How it was run is in docs/listening.md.
const heard = [
  { value: "365", label: "put with the right person" },
  { value: "47", label: "marked \u201cnot sure\u201d" },
  { value: "0", label: "put with the wrong person" },
];

const privacy = [
  { what: "Sound", where: "Turned into text on your computer, then dropped. Unless you choose Deepgram, which is a cloud service." },
  { what: "Voices", where: "Forgotten when you start a new session. Saved only if that person said yes, and deleted with one click." },
  { what: "The words", where: "Kept in your history on this computer, and sent to whichever model you pick so it can think. Pick a local one and nothing leaves." },
  { what: "Your bot\u2019s files", where: "Read on your computer. Anything about real people is off until you turn it on. Passwords and keys are thrown out." },
];

const faqs = [
  { q: "Does everyone need to know it\u2019s on?", a: "Tell them. In plenty of places the law says everyone has to agree, and it\u2019s the decent thing to do anyway. prmptr asks you to confirm before it listens the first time, and shows when it\u2019s listening." },
  { q: "Can it really tell how people feel?", a: "It guesses from what they said, the way a friend would. It can\u2019t hear a shaky voice or see a face. When it\u2019s guessing, it says so." },
  { q: "What does it get wrong?", a: "Two people talking over each other, bad phone lines, and very short lines like \u201cyeah\u201d. It should leave those as \u201cnot sure\u201d. One tap fixes a line." },
  { q: "How fast is it?", a: "Writing down what was said takes under a second on a decent desktop. The advice depends on your model. In our tests most answers took six to twelve seconds." },
  { q: "Will it write something nasty for me?", a: "It\u2019ll show you the thing you want to say and what it\u2019ll cost you. Then it\u2019ll give you something better. It can be filthy and blunt. It won\u2019t be cruel for fun." },
  { q: "What do I need?", a: "Windows 10 or 11, or Linux. There\u2019s one speech model to download, 731 MB. For the advice, use Claude Code or Codex if you have them, an API key, or a local model." },
];

function CutButton({ href, children, primary = true }: PropsWithChildren<{ href: string; primary?: boolean }>) {
  return (
    <span className={`prmptr-cut-button-wrap p-px ${primary ? "bg-[var(--color-on-signal)]" : "bg-[var(--color-on-signal-soft)]"}`}>
      <a
        href={href}
        className={`prmptr-cut-button inline-flex h-[54px] items-center gap-2.5 whitespace-nowrap px-7 font-mono text-[13px] font-bold ${
          primary
            ? "bg-[var(--color-on-signal)] text-[var(--color-ink)] hover:bg-[var(--color-signal)] hover:text-[var(--color-on-signal)]"
            : "bg-[var(--color-signal)] text-[var(--color-on-signal)] hover:bg-[var(--color-on-signal)] hover:text-[var(--color-ink)]"
        }`}
      >
        {children}
      </a>
    </span>
  );
}

function Section({ id, children, className = "" }: PropsWithChildren<{ id?: string; className?: string }>) {
  return (
    <section id={id} className={`border-b border-[var(--color-rule)] ${className}`}>
      <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-8 lg:px-9 lg:py-[120px]">{children}</div>
    </section>
  );
}

const H2 = "text-[clamp(2.25rem,4.4vw,4rem)] font-medium leading-[1] tracking-[-0.03em] text-balance";
const LEDE = "max-w-[52ch] text-[18px] leading-[1.6] text-[var(--color-ink-2)]";

/** Same insult, different friend. Written by hand, and it says so. */
function Voices() {
  const [id, setId] = useState("witty");
  const persona = PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
  const s = persona.sample!;
  return (
    <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-20">
      <div role="radiogroup" aria-label="Who's in your ear" className="border-t border-[var(--color-rule)]">
        {PERSONAS.filter((p) => p.sample).map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === id}
            onClick={() => setId(p.id)}
            className={`block w-full border-b border-[var(--color-rule)] py-5 text-left transition-colors ${p.id === id ? "text-[var(--color-accent-text)]" : "text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"}`}
          >
            <span className="block text-[26px] font-medium leading-tight tracking-[-0.02em]">{p.name}</span>
            <span className="mt-1 block text-[15px] text-[var(--color-ink-2)]">{p.about}</span>
          </button>
        ))}
      </div>
      <div className="flex min-h-[420px] flex-col justify-center gap-8 lg:pl-4" aria-live="polite">
        <div>
          <p className="text-[15px] text-[var(--color-ink-3)]">{s.who}</p>
          <p className="mt-1.5 text-[26px] leading-snug">&ldquo;{s.theySaid}&rdquo;</p>
        </div>
        <p className="border-l border-[var(--color-rule-strong)] pl-5 text-[17px] text-[var(--color-ink-3)] line-through">{s.blurt}</p>
        <p className="max-w-[36ch] text-[22px] leading-[1.4] text-[var(--color-ink-2)]">{s.hold}</p>
        <div>
          <p className="text-[15px] text-[var(--color-accent-text)]">Say this</p>
          <p className="mt-2 max-w-[20ch] text-[clamp(2.1rem,3.6vw,3.4rem)] font-medium leading-[1.08] tracking-[-0.025em] text-balance">{s.say}</p>
        </div>
        <p className="text-[14px] text-[var(--color-ink-3)]">We wrote these examples. In the app, your model writes them.</p>
      </div>
    </div>
  );
}

export default function PrmptrLanding() {
  return (
    <main className="prmptr-page relative min-h-screen selection:bg-[var(--color-accent-line)]">
      <section id="top" className="prmptr-signal-band relative overflow-hidden">
        <Logo className="pointer-events-none absolute -right-[110px] -top-[70px] hidden h-[1000px] w-[1000px] text-[var(--color-ink)] opacity-15 lg:block" />
        <nav className="relative mx-auto flex max-w-[1360px] items-center justify-between px-5 pt-6 sm:px-8 lg:px-9" aria-label="Main">
          <a href="#top" className="flex items-center gap-2.5">
            <Logo size={22} bold />
            <span className="font-mono text-[21px] font-semibold tracking-[0.06em]">PRMPTR</span>
          </a>
          <div className="flex items-center gap-6 text-[15px]">
            <a href="#voices" className="hidden md:inline">Who&rsquo;s in your ear</a>
            <a href="#privacy" className="hidden md:inline">Privacy</a>
            <a href="#faq" className="hidden md:inline">Questions</a>
            <a href={REPO_URL}>GitHub</a>
          </div>
        </nav>
        <div className="relative mx-auto max-w-[1360px] px-5 pb-24 pt-24 sm:px-8 lg:px-9 lg:pb-[120px] lg:pt-[130px]">
          <h1 className="prmptr-rise max-w-[13ch] text-[clamp(3rem,7.6vw,7.25rem)] font-medium leading-[0.94] tracking-[-0.04em]">Somebody on your side, in your ear.</h1>
          <p className="prmptr-rise prmptr-rise-delay-1 mt-9 max-w-[46ch] text-[19px] leading-[1.5] sm:text-[22px]">
            prmptr hears everyone in the room, keeps track of who said what, and catches you before you say the thing you&rsquo;ll regret. Then it hands you something better, in your own words.
          </p>
          <div className="prmptr-rise prmptr-rise-delay-2 mt-11 flex flex-wrap gap-4">
            <CutButton href={DOWNLOAD_URL}>
              <DownloadSimple size={17} weight="bold" />
              Download it free
            </CutButton>
            <CutButton href="#app" primary={false}>
              See it at dinner
            </CutButton>
          </div>
        </div>
      </section>

      <Section id="app">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
          <h2 className={H2}>Your brother has a go. You get a second to think.</h2>
          <p className={LEDE}>
            Everyone gets their own column. On the right: what&rsquo;s going on, what you&rsquo;re about to blurt out, and what to say instead. This is a practice scene from the app. Danny isn&rsquo;t real.
          </p>
        </div>
        <figure className="mt-14 border border-[var(--color-rule-strong)]">
          <img src="/screenshots/room.png" width={1920} height={1080} alt="The prmptr window. Danny, Mum and You each have a column of what they said. Beside it, prmptr suggests a calmer line." className="block h-auto w-full" />
        </figure>
      </Section>

      <Section className="bg-[var(--color-paper-2)]">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
          <div>
            <h2 className={H2}>Five of them, listening.</h2>
            <p className={`mt-6 ${LEDE}`}>Each one has a single job. You see what they noticed, and you hear about it when they disagree.</p>
          </div>
          <dl className="border-t border-[var(--color-rule)]">
            {team.map((m) => (
              <div key={m.name} className="grid gap-x-8 gap-y-1 border-b border-[var(--color-rule)] py-6 sm:grid-cols-[150px_1fr] sm:items-baseline">
                <dt className="text-[28px] font-medium tracking-[-0.02em]">{m.name}</dt>
                <dd className="text-[19px] leading-[1.5] text-[var(--color-ink-2)]">{m.job}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section id="voices">
        <h2 className={`max-w-[18ch] ${H2}`}>Same dinner. Pick who&rsquo;s in your ear.</h2>
        <Voices />
      </Section>

      <Section className="bg-[var(--color-paper-2)]">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
          <h2 className={H2}>Got a bot you already like? Bring it.</h2>
          <p className={LEDE}>
            Drop in its SOUL.md, IDENTITY.md, USER.md or whatever you&rsquo;ve got. prmptr shows you what it learned, line by line. Change it, untick it, or bin the lot.
          </p>
        </div>
          <figure className="mt-14 border border-[var(--color-rule-strong)]">
            <img src="/screenshots/bot.png" width={1920} height={1080} alt="A bot called Biscuit after import. Its way of talking and its limits are ticked. A line about a real person is left unticked." className="block h-auto w-full" />
          </figure>
      </Section>

      <Section>
        <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 className={H2}>It would rather say &ldquo;not sure&rdquo; than blame the wrong person.</h2>
            <p className={`mt-6 ${LEDE}`}>
              We fed it 24 made-up conversations, cut together from recordings of 40 real people. It split them into 412 lines.
            </p>
            <p className={`mt-4 ${LEDE}`}>
              Those people were reading aloud in quiet rooms, one at a time. Your kitchen is harder. On simulated bad phone lines it was unsure about a quarter of the time, and now and then it was wrong.{" "}
              <a href={`${REPO_URL}/blob/main/docs/listening.md`} className="text-[var(--color-ink)] underline underline-offset-4">How we tested it</a>
            </p>
          </div>
          <dl className="self-end border-t border-[var(--color-rule)]">
            {heard.map((h) => (
              <div key={h.label} className="flex items-baseline justify-between gap-6 border-b border-[var(--color-rule)] py-6">
                <dt className="text-[19px] text-[var(--color-ink-2)]">{h.label}</dt>
                <dd className="text-[clamp(3rem,5vw,4.5rem)] font-medium leading-none tracking-[-0.04em] tabular-nums">{h.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section id="privacy" className="bg-[var(--color-paper-2)]">
        <h2 className={`max-w-[20ch] ${H2}`}>Where everything goes.</h2>
        <dl className="mt-14 border-t border-[var(--color-rule)]">
          {privacy.map((p) => (
            <div key={p.what} className="grid gap-x-12 gap-y-2 border-b border-[var(--color-rule)] py-7 md:grid-cols-[minmax(0,0.5fr)_minmax(0,1fr)] md:items-baseline">
              <dt className="text-[26px] font-medium tracking-[-0.02em]">{p.what}</dt>
              <dd className="max-w-[60ch] text-[18px] leading-[1.6] text-[var(--color-ink-2)]">{p.where}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="faq">
        <h2 className={H2}>Fair questions.</h2>
        <div className="mt-14 grid gap-x-20 gap-y-12 md:grid-cols-2">
          {faqs.map((f) => (
            <div key={f.q}>
              <h3 className="text-[22px] font-medium leading-snug tracking-[-0.02em]">{f.q}</h3>
              <p className="mt-3 max-w-[56ch] text-[17px] leading-[1.65] text-[var(--color-ink-2)] text-pretty">{f.a}</p>
            </div>
          ))}
        </div>
      </Section>

      <section className="prmptr-signal-band relative overflow-hidden">
        <div className="relative mx-auto max-w-[1360px] px-5 py-24 sm:px-8 lg:px-9 lg:py-[130px]">
          <h2 className="max-w-[15ch] text-[clamp(2.75rem,6.4vw,6rem)] font-medium leading-[0.96] tracking-[-0.035em]">Try the dinner. Danny can take it.</h2>
          <p className="mt-7 max-w-[44ch] text-[19px] leading-[1.5]">Practice scenes come with the app. Nothing listens until you say so.</p>
          <div className="mt-10 flex flex-wrap gap-4">
            <CutButton href={DOWNLOAD_URL}>
              <DownloadSimple size={17} weight="bold" />
              Download it free
            </CutButton>
            <CutButton href={REPO_URL} primary={false}>
              <GithubLogo size={17} weight="bold" />
              Read the code
            </CutButton>
          </div>
        </div>
      </section>

      <footer className="bg-[var(--color-paper-footer)]">
        <div className="mx-auto grid max-w-[1360px] gap-9 px-5 pb-12 pt-14 text-[15px] sm:grid-cols-2 sm:px-8 lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))] lg:px-9">
          <div>
            <span className="flex items-center gap-2.5">
              <Logo size={20} bold className="text-[var(--color-accent-text)]" />
              <span className="font-mono text-lg font-semibold tracking-[0.06em]">PRMPTR</span>
            </span>
            <p className="mt-4 flex items-center gap-2 text-[var(--color-ink-2)]"><AppWindow size={16} /> Windows and Linux. Free, MIT licensed.</p>
          </div>
          <FooterColumn title="Project" links={[["GitHub", REPO_URL], ["Downloads", `${REPO_URL}/releases`], ["Report a problem", `${REPO_URL}/issues`]]} />
          <FooterColumn title="Read" links={[["Getting started", `${REPO_URL}#readme`], ["How it listens", `${REPO_URL}/blob/main/docs/listening.md`], ["Contributing", `${REPO_URL}/blob/main/CONTRIBUTING.md`]]} />
        </div>
      </footer>
    </main>
  );
}

function FooterColumn({ title, links }: { title: string; links: Array<[string, string]> }) {
  return (
    <div className="flex flex-col gap-2.5 text-[15px] text-[var(--color-ink-2)]">
      <p className="mb-1 font-medium text-[var(--color-ink)]">{title}</p>
      {links.map(([label, href]) => (
        <a key={label} href={href} className="whitespace-nowrap transition-colors hover:text-[var(--color-accent-text)]">
          {label}
        </a>
      ))}
    </div>
  );
}
