// "More from the makers" links in the footer (components/Footer.tsx), on every page.
// utm_source lets each site's analytics see the visits that came from Higgsview.
const from = (url: string) => `${url}?utm_source=higgsview&utm_medium=referral`;

export const PROJECTS: { name: string; url: string; blurb: string }[] = [
  { name: "Carinly", url: from("https://carinly.com"), blurb: "Stay close in a long-distance relationship: private chat, two clocks, visit planning and shared moments." },
  { name: "Effortless Social Media", url: from("https://effortlesssocialmedia.zerotouchai.com"), blurb: "Finds news in your field, writes posts for every platform and publishes them once you approve." },
  { name: "Effortless Cold Calling", url: from("https://effortlesscoldcalling.zerotouchai.com"), blurb: "An AI voice agent that calls your leads, books callbacks and emails you every result." },
  { name: "Effortless UGC", url: from("https://effortlessugc.netlify.app"), blurb: "Upload a product photo and get scroll-stopping UGC-style ad images made from your brand." },
  { name: "ManyReply", url: from("https://manyreply-free-docs.vercel.app"), blurb: "Anyone who comments your keyword on Instagram gets your link in a DM, automatically." },
  { name: "Higgsview", url: "/", blurb: "A free AI video and image studio with the top models at raw prices, no subscription." },
];
