@AGENTS.md

This is the public, self-hostable sibling of the private Higgsview app. Features and fixes are ported here from there, and the
two share one version number (`VERSION` in `components/AccountMenu.tsx` + `package.json`). Keep it generic and safe to publish:

- No owner-specific values: no personal email, domain, Google client ID, project IDs or keys. Use the env vars in `.env.example`
  (`SITE_HOST`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SITE_OWNER`, `OWNER_EMAIL`).
- Keep `lib/kieLinks.ts` (the Kie.ai referral code) and the "More from the makers" footer (`components/Footer.tsx`, `components/MoreFromMakers.tsx`, copied from github.com/ZeroTouchAI/More-from-the-makers).
- If you fix something here that the private repo lacks (e.g. the address check in `lib/run.ts`), tell the owner so it is ported back.

## New feature = new image

Anything new that shows a card (an app in `lib/apps.ts`, a create-video model on the home page) ships **with its picture, in the same change**:
1. `node scripts/thumb-prompts.ts` prints a starting prompt for every card that has no picture yet. Rewrite each as one concrete visual scene (the descriptions read like ad copy).
2. Generate them with FLUX.2 Pro (about $0.025 each) and look at each one before using it.
3. Save as JPEG: `public/thumbs/<appId>.jpg` (480 px wide, 4:3) or `public/thumbs/model-<modelId>.jpg` (640 px wide, 16:9).
4. `npm run check` fails while any card has no picture. Don't open a PR until it passes.
