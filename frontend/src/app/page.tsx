import Link from "next/link";
import { Check, Heart, Images, Link2, Lock, ScanFace, Smile } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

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

/** Decorative stack of raised "prints" built from the kit, so the hero needs no image files. */
function Collage() {
  const print = "raised absolute flex h-36 w-36 items-center justify-center rounded-card p-2.5 sm:h-40 sm:w-40";
  const well = "inset flex h-full w-full items-center justify-center rounded-panel text-accent";
  return (
    <div aria-hidden className="relative mx-auto h-72 w-full max-w-md sm:h-80">
      <div className={`${print} left-2 top-6 -rotate-6`}>
        <div className={well}><Smile className="h-14 w-14" strokeWidth={2} /></div>
      </div>
      <div className={`${print} right-2 top-0 rotate-6`}>
        <div className={well}><ScanFace className="h-14 w-14" strokeWidth={2} /></div>
      </div>
      <div className={`${print} bottom-0 left-1/2 -translate-x-1/2 -rotate-2`}>
        <div className={well}><Heart className="h-14 w-14" strokeWidth={2} fill="currentColor" /></div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 px-6 pt-6">
        <Logo />
        <nav aria-label="Account" className="flex items-center gap-3">
          <Link href="/login" className={buttonClasses({ variant: "ghost" })}>
            Sign in
          </Link>
          <Link href="/register" className={buttonClasses({ variant: "primary" })}>
            Get started
          </Link>
        </nav>
      </header>

      <main className="flex flex-1 flex-col gap-16 pb-16">
        <section className="mx-auto grid w-full max-w-[1120px] items-center gap-10 px-6 pt-12 md:grid-cols-2">
          <div className="text-center md:text-left">
            <Badge className="mb-5">
              <Heart className="h-3.5 w-3.5" strokeWidth={2} fill="currentColor" aria-hidden /> For friends, families and group trips
            </Badge>
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-ink sm:text-6xl">
              Every face.
              <br />
              Every memory.
              <br />
              <span className="text-accent">One place.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-lg text-lg font-medium text-ink-muted md:mx-0">
              Stop hunting through hundreds of trip photos. OurFrames finds the pictures each person appears in and puts them in a private gallery.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4 md:justify-start">
              <Link href="/register" className={buttonClasses({ variant: "primary" })}>
                Create your first event folder
              </Link>
              <Link href="/login" className={buttonClasses({ variant: "secondary" })}>
                I have an account
              </Link>
            </div>
          </div>
          <Collage />
        </section>

        <section aria-labelledby="how" className="mx-auto w-full max-w-[1120px] px-6">
          <h2 id="how" className="text-center text-3xl font-extrabold tracking-tight text-ink">
            How it works
          </h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title}>
                <Card className="relative h-full">
                  <span className="absolute right-6 top-6 flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-extrabold text-white shadow-raised-sm">{i + 1}</span>
                  <span className="inset flex h-[52px] w-[52px] items-center justify-center rounded-2xl text-accent">
                    <Icon className="h-6 w-6" strokeWidth={2} aria-hidden />
                  </span>
                  <h3 className="mt-5 text-xl font-extrabold tracking-tight text-ink">{title}</h3>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-ink-muted">{text}</p>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="privacy" className="mx-auto w-full max-w-[1120px] px-6">
          <Card className="grid gap-8 md:grid-cols-2 md:p-12">
            <div>
              <span className="inset flex h-[52px] w-[52px] items-center justify-center rounded-2xl text-accent">
                <Lock className="h-6 w-6" strokeWidth={2} aria-hidden />
              </span>
              <h2 id="privacy" className="mt-5 text-3xl font-extrabold tracking-tight text-ink">
                Private by design
              </h2>
              <p className="mt-3 font-medium text-ink-muted">Faces are sensitive. OurFrames asks first, keeps as little as possible, and lets everyone take their data back.</p>
            </div>
            <ul className="space-y-4">
              {privacy.map((p) => (
                <li key={p} className="flex items-start gap-3 text-sm font-semibold text-ink">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-white shadow-raised-sm">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section className="mx-auto w-full max-w-[1120px] px-6 text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink">Ready to gather your memories?</h2>
          <Link href="/register" className={buttonClasses({ variant: "primary", className: "mt-6" })}>
            Get started
          </Link>
        </section>
      </main>

      <footer className="px-6 pb-8 text-center text-xs font-medium text-ink-muted">
        Face recognition is used only with each person&apos;s consent.{" "}
        <Link href="/status" className="font-bold underline underline-offset-2 hover:text-accent">System status</Link>
      </footer>
    </div>
  );
}
