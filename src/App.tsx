import { motion } from "motion/react";
import { ChevronDown, ExternalLink, ArrowRight } from "lucide-react";
import { useState, useEffect, cloneElement, isValidElement, ReactNode, ReactElement } from "react";
import { Link } from "react-router-dom";
import { VideoShowcase, ArtistBadge, SHOWCASE } from "./VideoShowcase";

const SUPABASE_URL = "https://ujlwuvkrxlvoswwkerdf.supabase.co";
const SUPABASE_KEY = "sb_publishable_O38oPBafrBoFrpi_rlWJvA_UJrulFsx";
const WALLET_ADDRESS = "FBXSuVueW9Z1U2RmgmYazAX1GGdzay75AKHD9ijJpszq";
const FALLBACK_BALANCE = 34.0001;
// BNDC's Discord guild id — the ArtCompute pool this site is built around.
// Pinned explicitly so the SPA never renders another guild's pool row.
const BNDC_GUILD_ID = "1076117621407223829";

// Treasury -> Modal conversion. The SOL was swapped once, so the transfer link
// is a single constant. Fill it in at cutover and the site links out to it;
// while it is null the site never renders a broken explorer link.
const CONVERSION_TX_URL: string | null = null;
// Pilot sizing: $1,000 of Modal credit, $900 allocatable to artists, $100 held
// back for platform overhead.
const PILOT_CREDIT_USD = 1000;
const PILOT_ARTIST_CREDIT_USD = 900;
const PILOT_OVERHEAD_USD = 100;

interface ComputePool {
  guild_id: string;
  treasury_funded_usd: number | null;
  credits_available_usd: number | null;
  active_machines: number | null;
  total_grants_modal: number | null;
  total_hours_delivered: number | null;
  solana_donation_wallet: string | null;
}

function toNum(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fmtUsd(v: number | string | null | undefined): string {
  const n = toNum(v);
  return n === null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function fmtNum(v: number | string | null | undefined): string {
  const n = toNum(v);
  return n === null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

function fmtSol(v: number): string {
  return v.toLocaleString("en-US", { maximumFractionDigits: 3 });
}

export default function App() {
  const [balance, setBalance] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [pool, setPool] = useState<ComputePool | null>(null);

  const [poolLoaded, setPoolLoaded] = useState(false);

  useEffect(() => {
    const fetchFunds = async () => {
      try {
        const rpcRes = await fetch("https://solana-rpc.publicnode.com", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0", id: 1, method: "getBalance",
            params: [WALLET_ADDRESS],
          }),
        });
        if (rpcRes.ok) {
          const rpcData = await rpcRes.json();
          if (rpcData.result) setBalance(rpcData.result.value / 1e9);
        }

        const res = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd"
        );
        if (res.ok) {
          const data = await res.json();
          setPrice(data.solana.usd);
        }
      } catch (e) {
        console.error("Error fetching treasury funds:", e);
      }
    };

    fetchFunds();
    const interval = setInterval(fetchFunds, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const poolHeaders = {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    };

    const fetchPool = async () => {
      try {
        // Deterministically pin the BNDC ArtCompute guild (Gate #1 finding #13);
        // fall back to the best-funded row only if that guild is not present.
        const pinned = await fetch(
          `${SUPABASE_URL}/rest/v1/public_pool_view?select=*&guild_id=eq.${BNDC_GUILD_ID}&limit=1`,
          { headers: poolHeaders }
        );
        if (!pinned.ok) throw new Error(`Supabase public_pool_view responded ${pinned.status}`);
        let rows = await pinned.json();

        if (!Array.isArray(rows) || rows.length === 0) {
          const ranked = await fetch(
            `${SUPABASE_URL}/rest/v1/public_pool_view?select=*&order=treasury_funded_usd.desc&limit=1`,
            { headers: poolHeaders }
          );
          if (ranked.ok) {
            const rankedRows = await ranked.json();
            if (Array.isArray(rankedRows)) rows = rankedRows;
          }
        }

        setPool(Array.isArray(rows) && rows.length > 0 ? rows[0] : null);
      } catch (e) {
        console.error("Error fetching compute pool:", e);
      } finally {
        setPoolLoaded(true);
      }
    };

    fetchPool();
    const interval = setInterval(fetchPool, 60000);
    return () => clearInterval(interval);
  }, []);

  const sol = balance ?? FALLBACK_BALANCE;
  const usd = price ? (sol * price).toLocaleString("en-US", { style: "currency", currency: "USD" }) : null;

  return (
    <div className="min-h-screen md:h-screen scanlines grain relative md:overflow-hidden overflow-auto flex flex-col">
      {/* Preload all profile pictures */}
      {SHOWCASE.map((s) => s.avatar.startsWith("/") ? <link key={s.avatar} rel="preload" as="image" href={s.avatar} /> : null)}
      <VideoShowcase>
        {(showcaseControls) => (
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="relative z-10 md:h-full flex flex-col md:overflow-hidden"
      >
        <header className="border-b border-white/8 px-5 md:px-10 py-3 md:py-4 flex justify-between items-center">
          <h1 className="text-[10px] font-bold tracking-[0.25em] uppercase text-white/50">
            ArtCompute
          </h1>
          <ArtistBadge {...showcaseControls} />
        </header>

        <div className="flex-1 flex flex-col md:flex-row min-h-0 md:overflow-hidden">
          {/* Left: Hero */}
          <div className="flex-1 px-5 md:px-12 py-5 md:py-0 md:flex md:flex-col md:justify-center md:overflow-y-auto md:border-r border-white/8">
            <section>
              <h2 className="font-serif text-2xl md:text-4xl font-normal leading-tight text-white/95 tracking-tight">
                Micro Grants for<br />Open Source AI Art
              </h2>
              <p className="text-xs md:text-sm leading-6 md:leading-7 text-white/75 mt-3 md:mt-5 max-w-md">
                Free GPU time for artists and developers training on open models. Get approved in
                Discord, get SSH into your own Modal GPU, and paste it straight into your coding
                agent. Share what you make and what you learn.
              </p>
              <p className="text-[10px] md:text-[11px] text-white/30 mt-1.5 md:mt-2 max-w-md">
                LoRAs, finetunes, control vectors, dataset experiments, open model research.
              </p>
            </section>

            <section className="grid grid-cols-3 gap-px mt-5 md:mt-10">
              <div className="border border-[#39ff14]/10 bg-[#39ff14]/[0.03] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#39ff14]/40">Compute</p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">Up to $75</p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">≈28h L40S · 19h A100 · 12h H100</p>
              </div>
              <div className="border border-[#a78bfa]/10 bg-[#a78bfa]/[0.03] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#a78bfa]/50">Approval</p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">Minutes</p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">AI review · mods for bigger asks</p>
              </div>
              <div className="border border-[#38bdf8]/10 bg-[#38bdf8]/[0.03] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#38bdf8]/50">Requirement</p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">Open source</p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">Release models + learnings</p>
              </div>
            </section>
            {/* Why Modal, not SOL — the money story */}
            <section className="mt-5 md:mt-9">
              <p className="text-[9px] md:text-[10px] font-bold tracking-[0.25em] uppercase text-white/30 mb-2.5 md:mb-3">
                Why Modal, not SOL?
              </p>
              <p className="text-[11px] md:text-xs leading-5 md:leading-6 text-white/55 max-w-md">
                Paying grants out in crypto was a blocker — dealing with wallets and funding cloud
                accounts slowed everyone down. So we transferred the treasury into Modal compute
                credits to unblock it, letting our Discord bot manage machines directly and hand
                approved artists direct SSH access (pasteable straight into your coding agent).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px mt-3 md:mt-4">
                {/* SOL treasury wallet — what is left, not what was donated */}
                <div className="border border-[#a78bfa]/10 bg-[#a78bfa]/[0.03] p-3 md:p-4">
                  <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#a78bfa]/50">
                    SOL Treasury Wallet
                  </p>
                  <p className="text-sm md:text-base font-bold mt-1.5 text-white/80">
                    {fmtSol(sol)} SOL
                  </p>
                  <p className="text-[10px] md:text-[11px] text-white/40 mt-0.5">
                    Remaining in SOL wallet{usd ? ` (≈ ${usd})` : ""}
                  </p>
                  <p className="text-[9px] text-white/25 mt-2 break-all select-all">{WALLET_ADDRESS}</p>
                  <a
                    href={`https://solscan.io/account/${WALLET_ADDRESS}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[9px] md:text-[10px] text-white/35 hover:text-[#39ff14]/60 transition-colors underline mt-1.5"
                  >
                    View on Solscan
                    <ExternalLink size={9} />
                  </a>
                  {CONVERSION_TX_URL && (
                    <a
                      href={CONVERSION_TX_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-[9px] md:text-[10px] text-white/35 hover:text-[#39ff14]/60 transition-colors underline mt-1.5"
                    >
                      [view transfer on Solscan]
                    </a>
                  )}
                </div>
                {/* Modal credits pool — funded total + unallocated credits */}
                <div className="border border-[#39ff14]/10 bg-[#39ff14]/[0.03] p-3 md:p-4">
                  <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#39ff14]/50">
                    Modal Credits Pool
                  </p>
                  {pool ? (
                    <>
                      <p className="text-sm md:text-base font-bold mt-1.5 text-white/80">
                        {fmtUsd(toNum(pool.treasury_funded_usd) ?? PILOT_CREDIT_USD)}
                      </p>
                      <p className="text-[10px] md:text-[11px] text-white/40 mt-0.5">
                        transferred into the Modal grant pool
                      </p>
                      <p className="text-sm md:text-base font-bold mt-2 text-[#39ff14]/70">
                        {fmtUsd(pool.credits_available_usd)}
                      </p>
                      <p className="text-[10px] md:text-[11px] text-white/40 mt-0.5">
                        Grant credits available — not yet allocated
                      </p>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-[9px] md:text-[10px] text-white/40">
                        <span>{fmtNum(pool.active_machines)} active machines</span>
                        <span>{fmtNum(pool.total_hours_delivered)} hours delivered</span>
                        <span>{fmtNum(pool.total_grants_modal)} artist grants</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-[10px] md:text-[11px] text-white/30 mt-2 leading-5">
                      {poolLoaded
                        ? `Pool data unavailable right now — the ${fmtUsd(PILOT_CREDIT_USD)} pilot is still funding GPU hours.`
                        : "Loading pool…"}
                    </p>
                  )}
                </div>
              </div>
              <p className="text-[10px] md:text-[11px] text-white/35 mt-2.5 leading-5 max-w-md">
                {fmtUsd(PILOT_CREDIT_USD)} pilot: {fmtUsd(PILOT_ARTIST_CREDIT_USD)} allocatable artist
                credits + {fmtUsd(PILOT_OVERHEAD_USD)} held back for overhead. Bigger asks go to a
                moderator, up to 80h. Donations to the same wallet are converted the same way.
              </p>
            </section>

            <section className="mt-6 md:mt-10 pb-2">
              <div className="flex items-center gap-3">
                <a
                  href="https://discord.gg/kEqEbsAb8Q"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 md:px-6 py-2.5 md:py-3 bg-[#39ff14]/15 border border-[#39ff14]/30 text-[#39ff14] text-xs md:text-sm hover:bg-[#39ff14]/25 transition-colors shadow-[0_0_20px_rgba(57,255,20,0.05)]"
                >
                  Request Compute <ExternalLink size={14} />
                </a>
                <Link
                  to="/grants"
                  className="inline-flex items-center gap-2 px-5 md:px-6 py-2.5 md:py-3 border border-white/10 text-white/50 text-xs md:text-sm hover:border-white/20 hover:text-white/70 transition-colors"
                >
                  View Grants <ArrowRight size={14} />
                </Link>
              </div>
              <Link
                to="/manifesto"
                className="inline-block text-[11px] md:text-xs text-white/45 hover:text-[#39ff14]/60 transition-colors mt-2 md:mt-3 underline"
              >
                What can you do with 10 GPU hours?
              </Link>
            </section>
          </div>

          {/* Right: FAQ */}
          <div className="px-5 md:flex-1 md:px-10 py-5 md:py-16 md:max-w-md md:overflow-y-auto">
            <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60 mb-5 md:mb-8 border-b border-white/10 pb-4">
              FAQ
            </h3>
            <FAQList>
              <FAQItem
                question="What can you do with 10 GPU hours?"
                answer={
                  <div className="space-y-3">
                    <p>
                      More than you'd think. Modern open models let you train control vectors,
                      LoRAs, and finetunes with very little compute.
                    </p>
                    <p>Two examples:</p>
                    <ul className="list-none space-y-2 pl-3 border-l border-white/10">
                      <li>
                        <span className="text-white/70">Train new control dimensions for LTX with IC-LoRAs</span>{" "}
                        — a whole new control dimension in as little as eight hours.
                      </li>
                      <li>
                        <span className="text-white/70">Train image-based control with edit LoRAs</span>{" "}
                        — like Flux2 and Qwen Edit. Add new modalities for tasks they can't do out of the box.
                      </li>
                    </ul>
                  </div>
                }
              />
              <FAQItem
                question="How do I get access to the GPU?"
                answer={
                  <div className="space-y-3">
                    <p>
                      It's your own machine — no queue, no shared scheduler. Whichever GPU your grant
                      was sized for: <span className="text-white/70">L40S</span>,{" "}
                      <span className="text-white/70">A100 80GB</span> or{" "}
                      <span className="text-white/70">H100</span>.
                    </p>
                    <p>
                      When your machine is up, the bot DMs you one message. Paste it into Claude Code,
                      Codex or Cursor, or run it in a terminal, and you're connected.
                    </p>
                    <p>
                      Your grant thread is your public record; your DM with the bot is your machine.
                    </p>
                  </div>
                }
              />
              <FAQItem
                question="How do I start and stop machines?"
                answer={
                  <div className="space-y-3">
                    <p>
                      DM the bot <span className="text-white/70">start</span> and it brings a machine
                      up in minutes. DM <span className="text-white/70">stop</span> when you're done;
                      the meter runs until you do. Files in{" "}
                      <span className="text-white/70">/workspace</span> are kept.
                    </p>
                    <p>
                      Post your progress in the grant thread — the thread is your public record, the DM
                      is your machine.
                    </p>
                  </div>
                }
              />
              <FAQItem
                question="What happens when my balance runs low?"
                answer={
                  <div className="space-y-3">
                    <p>
                      You get low-balance warnings at <span className="text-white/70">3 hours</span>{" "}
                      and <span className="text-white/70">1 hour</span> of remaining compute, so nothing
                      shuts off by surprise.
                    </p>
                    <p>
                      If the grant depletes before you've pulled your results, free{" "}
                      <span className="text-white/70">CPU file-rescue mode</span> spins up a cheap CPU
                      sandbox so you can recover checkpoints and datasets, then download them.
                    </p>
                  </div>
                }
              />
              <FAQItem
                question="Can I get more compute later?"
                answer={
                  <div className="space-y-3">
                    <p>
                      Yes — post progress in your public thread and ask. Re-ups are automatic while
                      your total stays under <span className="text-white/70">$75</span> and under{" "}
                      <span className="text-white/70">2× your first grant</span>.
                    </p>
                    <p>
                      Past that, a moderator decides. Re-ups are public, same as the original grant.
                    </p>
                  </div>
                }
              />
              <FAQItem
                question="How much funding is available?"
                answer={
                  <div className="space-y-3 leading-relaxed">
                    <p>
                      Random degens created a memecoin based on <a href="https://x.com/peteromallet/status/2029377317433192709/quotes" target="_blank" rel="noopener noreferrer" className="underline text-white/50 hover:text-[#39ff14]/60">one of my tweets</a>. This resulted in me
                      getting creator fees and I donated 100% of them to open source to not profit off
                      their gambling.{" "}
                      <a href="https://pom.voyage/assorted/accountability#pisscoin-grants" target="_blank" rel="noopener noreferrer" className="underline text-white/50 hover:text-[#39ff14]/60">
                        Full details here.
                      </a>
                    </p>
                    <p>
                      I moved the treasury — about {fmtSol(FALLBACK_BALANCE)} SOL — into{" "}
                      <span className="text-white/70 font-bold">
                        {fmtUsd(toNum(pool?.treasury_funded_usd) ?? PILOT_CREDIT_USD)}
                      </span>{" "}
                      of Modal GPU credit: {fmtUsd(PILOT_ARTIST_CREDIT_USD)} for artist grants and{" "}
                      {fmtUsd(PILOT_OVERHEAD_USD)} held back for overhead.
                      {CONVERSION_TX_URL && (
                        <>
                          {" "}
                          <a
                            href={CONVERSION_TX_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline text-white/50 hover:text-[#39ff14]/60"
                          >
                            view transfer on Solscan
                          </a>
                          .
                        </>
                      )}
                    </p>
                    <p>
                      {pool ? (
                        <>
                          Grant credits available right now:{" "}
                          <span className="text-[#39ff14]/70 font-bold">
                            {fmtUsd(pool.credits_available_usd)}
                          </span>{" "}
                          — {fmtNum(pool.active_machines)} machines running,{" "}
                          {fmtNum(pool.total_hours_delivered)} hours delivered.
                        </>
                      ) : (
                        "Live pool totals are unavailable right now."
                      )}
                    </p>
                    <p>
                      No wallet, nothing to claim: a grant is compute you connect to directly, never a
                      crypto payout.
                    </p>
                    <div className="space-y-1 pt-2 text-[10px]">
                      <p className="uppercase tracking-widest font-bold text-white/30">Treasury wallet</p>
                      <p>Address: <span className="break-all select-all text-white/40">{WALLET_ADDRESS}</span></p>
                      <p>
                        Explorer:{" "}
                        <a href={`https://solscan.io/account/${WALLET_ADDRESS}`} target="_blank" rel="noopener noreferrer" className="underline text-white/40 hover:text-[#39ff14]/60">
                          solscan.io
                        </a>
                      </p>
                      <p>Network: Solana Mainnet</p>
                    </div>
                  </div>
                }
              />
              <FAQItem
                question="What kinds of models can I train?"
                answer={
                  <div className="space-y-3">
                    <p>
                      Our grants are open to any open-source project, but we prioritize projects that are
                      generalizable — not just training a single style or action, but enabling many styles
                      and use cases.
                    </p>
                    <p>
                      Paradigms like IC-LoRAs and edit LoRAs are great examples: rather than producing one
                      narrow output, they create new control dimensions and modalities that benefit the whole
                      community. We believe this kind of work magnifies the impact of compute grants and
                      represents the most exciting opportunity available today.
                    </p>
                    <p>
                      That said, we're open to other kinds of projects as well — some of our existing grants
                      don't fall neatly into this category.
                    </p>
                    <p>
                      We don't fund explicitly NSFW models — projects whose sole purpose is generating
                      not-safe-for-work content. However, we don't prohibit projects that could be used for
                      that so long as they have clear vanilla use cases as well.
                    </p>
                  </div>
                }
              />
              <FAQItem
                question="Do I need prior experience?"
                answer="Merit and reputation help — public contributions, previous work, and clearly articulated training goals — but it's okay if you're new, just start small."
              />
              <FAQItem
                question="What happens after I get the grant?"
                answer="Run your project — whether successful or not — and post progress updates in your public thread so others can follow and build on what you learned. Re-ups are decided from those updates."
              />
              <FAQItem
                question="Can I use this for commercial projects?"
                answer="As long as the resulting model and learnings are released openly, yes. We want to accelerate the open source ecosystem."
              />
              <FAQItem
                question="How can I donate?"
                answer={
                  <div className="space-y-2">
                    <p>
                      Send SOL to the treasury — every donation is converted into Modal compute
                      credits that fund GPU grants:
                    </p>
                    <p className="break-all select-all text-white/40">
                      {WALLET_ADDRESS}
                    </p>
                    <p>
                      <a href={`https://solscan.io/account/${WALLET_ADDRESS}`} target="_blank" rel="noopener noreferrer" className="underline text-white/50 hover:text-[#39ff14]/60">
                        View on Solscan
                      </a>
                    </p>
                  </div>
                }
              />
            </FAQList>
          </div>
        </div>

        <footer className="border-t border-white/8 px-5 md:px-10 py-3 md:py-4 flex justify-between items-center text-[10px] uppercase tracking-[0.15em] text-white/30 backdrop-blur-[4px]">
          <span>&copy; 2026 ArtCompute</span>
          <span>
            A{" "}
            <a href="https://banodoco.ai" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#39ff14]/40">
              Banodoco
            </a>{" "}
            project
          </span>
        </footer>
      </motion.main>
        )}
      </VideoShowcase>
    </div>
  );
}

function FAQList({ children }: { children: ReactNode }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const items = Array.isArray(children) ? children : [children];

  return (
    <div>
      {items.map((child, i) =>
        isValidElement(child)
          ? cloneElement(child as ReactElement<{ isOpen?: boolean; onToggle?: () => void }>, {
              isOpen: openIndex === i,
              onToggle: () => setOpenIndex(openIndex === i ? null : i),
            })
          : child
      )}
    </div>
  );
}

function FAQItem({
  question,
  answer,
  isOpen = false,
  onToggle,
}: {
  question: string;
  answer: ReactNode;
  isOpen?: boolean;
  onToggle?: () => void;
}) {
  return (
    <div className="group border-b border-white/8">
      <div className="flex justify-between items-start gap-4 cursor-pointer py-4" onClick={onToggle}>
        <h4 className={`text-xs leading-relaxed transition-colors group-hover:text-[#39ff14]/60 ${isOpen ? "text-white/85" : "text-white/55"}`}>
          {question}
        </h4>
        <ChevronDown
          size={14}
          className={`shrink-0 mt-0.5 ${isOpen ? "rotate-180" : ""} text-white/30`}
        />
      </div>
      {isOpen && (
        <div className="pb-4 text-xs leading-relaxed text-white/45">
          {answer}
        </div>
      )}
    </div>
  );
}
