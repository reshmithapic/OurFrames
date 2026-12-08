import Link from "next/link";
import { Heart, Images, Link2, Lock, ScanFace, Smile } from "lucide-react";
import { Logo } from "@/components/layout/Logo";

const steps = [
  { icon: Images, title: "Upload once", text: "One person adds every trip photo in one place. No more chasing friends for pictures." },
  { icon: Link2, title: "Invite friends", text: "Share a link. Each friend joins and registers a quick selfie, only if they want to." },
  { icon: ScanFace, title: "Get your photos", text: "Face matching builds a personal gallery for everyone. Download it all as a ZIP." },
];

const privacy = [
  "Face recognition only with each person's consent",
  "Your selfie is never stored, only a numeric template",
  "Friends see only the photos they appear in",
  "Withdraw any time and your data is deleted",
];

/** Decorative collage of "prints" built with CSS, so the hero has a photo-album feel without any image files. */
function Collage() {
  const print = "absolute rounded-2xl bg-white p-2 pb-8 shadow-lift";
  return (
    <div aria-hidden className="relative mx-auto h-72 w-full max-w-md sm:h-80">
      <div className={`${print} left-2 top-6 w-40 -rotate-6 sm:w-44`}>
        <div className="flex h-36 items-center justify-center rounded-xl bg-gradient-to-br from-orange-200 to-rose-300 sm:h-40">
          <Smile className="h-14 w-14 text-white/90" />
        </div>
      </div>
      <div className={`${print} right-2 top-0 w-40 rotate-6 sm:w-44`}>
        <div className="flex h-36 items-center justify-center rounded-xl bg-gradient-to-br from-lime-200 to-emerald-300 sm:h-40">
          <ScanFace className="h-14 w-14 text-white/90" />
        </div>
      </div>
      <div className={`${print} bottom-0 left-1/2 w-44 -translate-x-1/2 -rotate-2 sm:w-48`}>
        <div className="flex h-36 items-center justify-center rounded-xl bg-gradient-to-br from-amber-200 to-orange-300 sm:h-40">
          <Heart className="h-14 w-14 fill-white/90 text-white/90" />
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/login" className="rounded-xl px-4 py-2 font-medium text-stone-700 hover:bg-stone-900/5">
            Sign in
          </Link>
          <Link href="/register" className="rounded-xl bg-brand-600 px-4 py-2 font-medium text-white shadow-sm hover:bg-brand-700">
            Get started
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
          <div className="text-center md:text-left">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-brand-100 px-3 py-1 text-xs font-medium text-brand-700">
              <Heart className="h-3.5 w-3.5 fill-current" aria-hidden /> For friends, families and group trips
            </p>
            <h1 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-stone-900 sm:text-6xl">
              Every face.
              <br />
              Every memory.
              <br />
              <span className="text-brand-600">One place.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-lg text-lg text-stone-600 md:mx-0">
              Stop hunting through hundreds of trip photos. OurFrames finds the pictures each person appears in and puts them in a private gallery.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
              <Link href="/register" className="rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-soft hover:bg-brand-700">
                Create your first trip
              </Link>
              <Link href="/login" className="rounded-xl border border-stone-300 bg-white/70 px-6 py-3 text-sm font-semibold text-stone-800 hover:bg-white">
                I have an account
              </Link>
            </div>
          </div>
          <Collage />
        </section>

        <section aria-labelledby="how" className="mx-auto w-full max-w-6xl px-4 py-12">
          <h2 id="how" className="text-center font-display text-3xl font-semibold text-stone-900">
            How it works
          </h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-2xl border border-stone-200/70 bg-white p-6 shadow-soft">
                <span className="absolute -top-3 left-6 flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-600">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 font-display font-display text-xl font-semibold text-stone-900">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="privacy" className="mx-auto w-full max-w-6xl px-4 py-12">
          <div className="grid gap-8 rounded-3xl bg-sage-100 p-8 md:grid-cols-2 md:p-12">
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-sage-600">
                <Lock className="h-5 w-5" aria-hidden />
              </span>
              <h2 id="privacy" className="mt-4 font-display text-3xl font-semibold text-stone-900">
                Private by design
              </h2>
              <p className="mt-3 text-stone-700">Faces are sensitive. OurFrames asks first, keeps as little as possible, and lets everyone take their data back.</p>
            </div>
            <ul className="space-y-3">
              {privacy.map((p) => (
                <li key={p} className="flex items-start gap-3 text-sm text-stone-800">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-600 text-xs text-white">✓</span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 text-center">
          <h2 className="font-display text-3xl font-semibold text-stone-900">Ready to gather your memories?</h2>
          <Link href="/register" className="mt-6 inline-block rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-soft hover:bg-brand-700">
            Get started
          </Link>
        </section>
      </main>

      <footer className="border-t border-stone-200/60 py-6 text-center text-xs text-stone-500">
        Face recognition is used only with each person&apos;s consent. <Link href="/status" className="underline">System status</Link>
      </footer>
    </div>
  );
}
