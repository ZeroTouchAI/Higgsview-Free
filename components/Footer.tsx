import { MakersFooter } from "./MoreFromMakers";

// The makers' shared footer (same look on all their sites), plus the Help and Privacy links (Google sign-in needs the latter).
export default function Footer() {
  return (
    <footer className="mt-auto bg-gradient-to-b from-[#352a8a] to-[#1e1a5c] px-4 py-5 text-center text-xs text-[#c9c5ee]">
      <MakersFooter color="#c9c5ee" link="#fff" size={13} />
      <p className="mt-3">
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
