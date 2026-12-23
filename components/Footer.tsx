import { PROJECTS } from "@/lib/projects";

// The makers' shared footer (same look on all their sites), plus the Help and Privacy links (Google sign-in needs the latter).
export default function Footer() {
  return (
    <footer className="mt-auto bg-gradient-to-b from-[#352a8a] to-[#1e1a5c] px-4 py-5 text-center text-xs text-[#c9c5ee]">
      <p className="text-sm">
        Powered by <a href="https://zerotouchai.com" target="_blank" rel="noreferrer" className="ml-1 font-semibold text-white hover:underline">ZeroTouchAI.com</a>
      </p>
      <p className="mt-4 text-sm font-semibold">More from the makers</p>
      <ul className="mx-auto mt-3 grid max-w-4xl gap-x-6 gap-y-3 text-left sm:grid-cols-2 lg:grid-cols-3">
        {PROJECTS.map((p) => (
          <li key={p.name}>
            <a href={p.url} target={p.url === "/" ? undefined : "_blank"} rel="noreferrer" className="text-[13px] font-semibold text-white underline underline-offset-2 hover:no-underline">{p.name}</a>
            <p>{p.blurb}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4">
        {process.env.NEXT_PUBLIC_SUPPORT_EMAIL && (
          <>
            <a href={`https://mail.google.com/mail/?view=cm&fs=1&to=${process.env.NEXT_PUBLIC_SUPPORT_EMAIL}&su=Higgsview%20help%20%2F%20feedback`} target="_blank" rel="noreferrer" className="hover:text-white">Help &amp; feedback</a>
            <span className="mx-2">·</span>
          </>
        )}
        <a href="/privacy" className="hover:text-white">Privacy</a>
      </p>
    </footer>
  );
}
