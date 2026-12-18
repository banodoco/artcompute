import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, ArrowLeft, ExternalLink } from "lucide-react";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { VideoShowcase, ArtistBadge, SHOWCASE } from "./VideoShowcase";

const SUPABASE_URL = "https://ujlwuvkrxlvoswwkerdf.supabase.co";
const SUPABASE_KEY = "sb_publishable_O38oPBafrBoFrpi_rlWJvA_UJrulFsx";
// Solana treasury — donations sent here are converted into Modal compute credits.
const WALLET_ADDRESS = "FBXSuVueW9Z1U2RmgmYazAX1GGdzay75AKHD9ijJpszq";
// The SOL -> Modal transfer happened once, so the explorer link is a single
// constant; while it is null the page renders no link rather than a broken one.
const CONVERSION_TX_URL: string | null = null;
// Pilot sizing, used only until public_pool_view reports the live totals.
const PILOT_CREDIT_USD = 1000;
// BNDC's Discord guild id — pinned so the page never renders another guild's pool row.
const BNDC_GUILD_ID = "1076117621407223829";

interface Attachment {
  url: string;
  filename: string;
}

interface Grant {
  id: string;
  thread_id: string | null;
  applicant_id: string | null;
  grant_mode: string;
  status: string;
  gpu_type: string | null;
  recommended_hours: number | null;
  gpu_rate_usd: number | null;
  total_cost_usd: number | null;
  initial_credit_usd: number | null;
  reup_credit_usd: number | null;
  spent_usd: number | null;
  remaining_usd: number | null;
  hours_granted: number | null;
  hours_used: number | null;
  hours_remaining: number | null;
  reup_count: number | null;
  machine_state: string | null;
  delivery_update_count: number | null;
  latest_delivery_status: string | null;
  display_name: string | null;
  avatar_url: string | null;
  thread_content: string | null;
  public_response: string | null;
  attachment_urls: Attachment[] | null;
  sol_amount: number | null;
  tx_signature: string | null;
  created_at: string | null;
  approved_at: string | null;
  paid_at: string | null;
  compute_activated_at: string | null;
  compute_depleted_at: string | null;
}

interface ComputePool {
  guild_id: string;
  treasury_funded_usd: number | null;
  credits_available_usd: number | null;
  solana_donation_wallet: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  active: "text-[#39ff14]/70 border-[#39ff14]/25 bg-[#39ff14]/[0.06]",
  depleted: "text-[#fbbf24]/70 border-[#fbbf24]/25 bg-[#fbbf24]/[0.06]",
  completed: "text-[#a78bfa]/70 border-[#a78bfa]/25 bg-[#a78bfa]/[0.06]",
};

function toNum(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fmtHours(v: number | string | null | undefined): string {
  const n = toNum(v);
  return n === null ? "—" : `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}h`;
}

function fmtUsd(v: number | string | null | undefined): string {
  const n = toNum(v);
  return n === null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatGpuType(gpu: string | null): string {
  if (!gpu) return "—";
  return gpu.replace(/_/g, " ");
}

async function fetchFromSupabase<T>(view: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${view}`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Supabase ${view} responded ${res.status}`);
  }
  // IDs are cast to TEXT by public_grants_view — no BigInt coercion needed.
  return res.json();
}

export default function GrantsPage() {
  const [grants, setGrants] = useState<Grant[]>([]);
  const [pool, setPool] = useState<ComputePool | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showFunding, setShowFunding] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        // One round trip for both views. A pool failure must never blank the grant
        // list, so that half degrades to the pilot sizing instead of throwing.
        const [grantsData, poolData] = await Promise.all([
          fetchFromSupabase<Grant[]>("public_grants_view?select=*&order=created_at.desc"),
          fetchFromSupabase<ComputePool[]>(
            `public_pool_view?select=*&guild_id=eq.${BNDC_GUILD_ID}&limit=1`
          ).catch((e) => {
            console.error("Failed to load compute pool:", e);
            return [] as ComputePool[];
          }),
        ]);
        setGrants(Array.isArray(grantsData) ? grantsData : []);
        setPool(Array.isArray(poolData) && poolData.length > 0 ? poolData[0] : null);
      } catch (e) {
        console.error("Failed to load grants:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Money, not a sum of mixed L40S / A100 / H100 / legacy SOL hours: what each
  // grant mode actually allocated. Credit includes re-ups so that
  // `Spent + Remaining = Credit` stays true per grant.
  const modalGrants = grants.filter((g) => g.grant_mode === "modal_compute");
  const legacyGrants = grants.length - modalGrants.length;
  const creditAllocatedUsd = modalGrants.reduce(
    (sum, g) => sum + (toNum(g.initial_credit_usd) ?? 0) + (toNum(g.reup_credit_usd) ?? 0),
    0
  );

  // Live pool numbers — the view is the truth, the pilot sizing is the stand-in
  // while it is unavailable.
  const creditsAvailableUsd = toNum(pool?.credits_available_usd) ?? PILOT_CREDIT_USD;
  const treasuryFundedUsd = toNum(pool?.treasury_funded_usd) ?? PILOT_CREDIT_USD;
  const donationWallet = pool?.solana_donation_wallet || WALLET_ADDRESS;

  return (
    <div className="min-h-screen scanlines grain relative flex flex-col">
      {SHOWCASE.map((s) => s.avatar.startsWith("/") ? <link key={s.avatar} rel="preload" as="image" href={s.avatar} /> : null)}
      <VideoShowcase>
        {(showcaseControls) => (
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="relative z-10 flex flex-col min-h-screen"
      >
        {/* Header */}
        <header className="border-b border-white/8 px-5 md:px-10 py-3 md:py-4 flex justify-between items-center">
          <Link
            to="/"
            className="text-[10px] font-bold tracking-[0.25em] uppercase text-white/50 hover:text-[#39ff14]/60 transition-colors flex items-center gap-2"
          >
            <ArrowLeft size={12} />
            ArtCompute
          </Link>
          <ArtistBadge {...showcaseControls} />
        </header>

        {/* Content */}
        <div className="flex-1 max-w-3xl mx-auto w-full px-5 md:px-10 py-8 md:py-16">
          {/* Title */}
          <section className="mb-8 md:mb-14">
            <h2 className="font-serif text-2xl md:text-4xl font-normal leading-tight text-white/95 tracking-tight">
              Approved Grants
            </h2>
            <p className="text-xs md:text-sm leading-6 text-white/45 mt-3 max-w-lg">
              Open source AI art projects funded through ArtCompute micro-grants — delivered as
              Modal GPU sandboxes with raw SSH access.
            </p>
            <p className="text-[11px] md:text-xs leading-5 text-white/30 mt-2 max-w-lg">
              Earlier grants were paid in SOL; new grants are Modal GPU credit with direct SSH.
            </p>
          </section>

          {/* Stats */}
          {!loading && grants.length > 0 && (
            <section className="grid grid-cols-2 md:grid-cols-4 gap-px mb-8 md:mb-14">
              <div className="border border-[#39ff14]/10 bg-[#39ff14]/[0.03] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#39ff14]/40">
                  Credits available
                </p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">
                  {fmtUsd(creditsAvailableUsd)}
                </p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">
                  not yet allocated
                </p>
              </div>
              <div className="border border-[#38bdf8]/10 bg-[#38bdf8]/[0.03] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#38bdf8]/50">
                  Grants
                </p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">
                  {grants.length}
                </p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">
                  approved
                </p>
              </div>
              <div className="border border-[#a78bfa]/10 bg-[#a78bfa]/[0.03] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#a78bfa]/50">
                  Modal credit
                </p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">
                  {fmtUsd(creditAllocatedUsd)}
                </p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">
                  allocated to artists
                </p>
              </div>
              <div className="border border-white/10 bg-white/[0.02] p-2.5 md:p-5">
                <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-white/35">
                  Legacy SOL
                </p>
                <p className="text-xs md:text-lg font-bold mt-1 md:mt-1.5 text-white/80">
                  {legacyGrants}
                </p>
                <p className="text-[9px] md:text-[10px] text-white/40 mt-0.5 md:mt-1">
                  earlier grants
                </p>
              </div>
            </section>
          )}

          {/* Funding & Transparency — all the money detail lives here, not on the homepage */}
          {!loading && (
            <section className="border border-white/8 bg-white/[0.02] mb-8 md:mb-14">
              <button
                onClick={() => setShowFunding(!showFunding)}
                className="w-full flex items-center justify-between gap-4 px-4 md:px-6 py-4 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
              >
                <span className="text-[9px] md:text-[10px] font-bold tracking-[0.25em] uppercase text-white/50">
                  Funding &amp; Transparency
                </span>
                <ChevronDown
                  size={14}
                  className={`text-white/25 transition-transform duration-200 ${
                    showFunding ? "rotate-180" : ""
                  }`}
                />
              </button>
              <AnimatePresence>
                {showFunding && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 md:px-6 pb-5 md:pb-6 border-t border-white/5">
                      <p className="text-[11px] md:text-xs leading-5 md:leading-6 text-white/55 mt-4 md:mt-5 max-w-xl">
                        Paying grants out in crypto was a blocker — wallets and funding cloud accounts
                        slowed everyone down. So we transferred the treasury into Modal compute
                        credits: the Discord bot manages machines directly and hands approved artists
                        SSH access to a GPU instead of a payout.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-px mt-3 md:mt-4">
                        <div className="border border-[#39ff14]/10 bg-[#39ff14]/[0.03] p-3 md:p-4">
                          <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#39ff14]/50">
                            Credits available
                          </p>
                          <p className="text-sm md:text-base font-bold mt-1.5 text-white/80">
                            {fmtUsd(creditsAvailableUsd)}
                          </p>
                          <p className="text-[10px] md:text-[11px] text-white/40 mt-0.5">
                            in Modal credit, available right now
                          </p>
                        </div>
                        <div className="border border-[#a78bfa]/10 bg-[#a78bfa]/[0.03] p-3 md:p-4">
                          <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-[#a78bfa]/50">
                            Transferred into Modal
                          </p>
                          <p className="text-sm md:text-base font-bold mt-1.5 text-white/80">
                            {fmtUsd(treasuryFundedUsd)}
                          </p>
                          <p className="text-[10px] md:text-[11px] text-white/40 mt-0.5">
                            the SOL treasury, converted to compute credits
                          </p>
                          {CONVERSION_TX_URL && (
                            <a
                              href={CONVERSION_TX_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[9px] md:text-[10px] text-white/35 hover:text-[#39ff14]/60 transition-colors underline mt-1.5"
                            >
                              View transfer on Solscan
                              <ExternalLink size={9} />
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 md:mt-5">
                        <p className="text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase text-white/30 mb-1.5">
                          SOL donation wallet
                        </p>
                        <p className="text-[9px] md:text-[10px] text-white/40 break-all select-all">
                          {donationWallet}
                        </p>
                        <a
                          href={`https://solscan.io/account/${donationWallet}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[9px] md:text-[10px] text-white/35 hover:text-[#39ff14]/60 transition-colors underline mt-1.5"
                        >
                          View on Solscan
                          <ExternalLink size={9} />
                        </a>
                        <p className="text-[10px] md:text-[11px] text-white/30 mt-2 leading-5">
                          Donations sent there are converted into Modal compute credits that fund GPU
                          grants. Nothing is ever paid out in crypto.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}

          {/* Loading */}
          {loading && (
            <div className="text-center py-20">
              <p className="text-xs text-white/30 tracking-[0.15em] uppercase animate-pulse">
                Loading grants...
              </p>
            </div>
          )}

          {/* No grants */}
          {!loading && grants.length === 0 && (
            <div className="text-center py-20">
              <p className="text-xs text-white/30 tracking-[0.15em] uppercase">
                No approved grants yet
              </p>
            </div>
          )}

          {/* Grant list */}
          <div className="space-y-px">
            {grants.map((grant, index) => {
              const isModal = grant.grant_mode === "modal_compute";
              const isExpanded = expandedId === grant.id;
              const displayName = grant.display_name || "Unknown";
              const reupCount = toNum(grant.reup_count) ?? 0;
              const attachments = Array.isArray(grant.attachment_urls)
                ? grant.attachment_urls.filter((a) => a && a.url)
                : [];
              const deliveryCount = toNum(grant.delivery_update_count) ?? 0;

              return (
                <motion.div
                  key={grant.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.08 }}
                  className="border border-white/8 bg-white/[0.02]"
                >
                  {/* Grant header — clickable */}
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : grant.id)}
                    className="w-full flex items-center justify-between gap-4 px-4 md:px-6 py-4 md:py-5 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 md:gap-4 min-w-0">
                      {/* Avatar */}
                      <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-white/8 flex-shrink-0 overflow-hidden border border-white/10">
                        {grant.avatar_url ? (
                          <img
                            src={grant.avatar_url}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-white/40">
                            {displayName[0]}
                          </div>
                        )}
                      </div>
                      {/* Name + project title */}
                      <div className="min-w-0">
                        <p className="text-xs md:text-sm font-bold text-white/80 truncate flex items-center gap-2">
                          {displayName}
                          {isModal && grant.machine_state === "running" && (
                            <span className="inline-flex items-center gap-1 text-[8px] font-bold tracking-[0.15em] uppercase text-[#39ff14]/70">
                              <span className="relative flex h-2 w-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#39ff14] opacity-60" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#39ff14]" />
                              </span>
                              live
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] md:text-[11px] text-white/30 truncate">
                          {grant.thread_content?.match(/^\*\*(.+?)\*\*/)?.[1] || "Grant Application"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 md:gap-5 flex-shrink-0">
                      {/* GPU type */}
                      {grant.gpu_type && (
                        <span className="hidden md:block text-[9px] tracking-[0.1em] uppercase text-white/25">
                          {formatGpuType(grant.gpu_type)}
                        </span>
                      )}
                      {/* Hours (modal) / hours+cost (legacy) */}
                      {isModal
                        ? toNum(grant.hours_granted) !== null && (
                            <div className="text-right leading-tight">
                              <p className="text-xs md:text-sm font-bold text-[#39ff14]/70">
                                {fmtHours(grant.hours_granted)}
                                {reupCount > 0 && (
                                  <span className="ml-1.5 text-[8px] md:text-[9px] font-bold tracking-[0.1em] uppercase align-middle text-[#a78bfa]/70 border border-[#a78bfa]/30 bg-[#a78bfa]/[0.06] px-1 py-0.5">
                                    +{reupCount} re-up{reupCount > 1 ? "s" : ""}
                                  </span>
                                )}
                              </p>
                              <p className="text-[9px] md:text-[10px] text-white/30 mt-0.5">
                                {fmtHours(grant.hours_remaining)} left
                              </p>
                            </div>
                          )
                        : toNum(grant.recommended_hours) !== null && (
                            <div className="text-right leading-tight">
                              <p className="text-xs md:text-sm font-bold text-[#39ff14]/70">
                                {fmtHours(grant.recommended_hours)}
                              </p>
                              {toNum(grant.total_cost_usd) !== null && (
                                <p className="text-[9px] md:text-[10px] text-white/30 mt-0.5">
                                  {fmtUsd(grant.total_cost_usd)}
                                </p>
                              )}
                            </div>
                          )}
                      {/* Mode badge */}
                      <span
                        className={`text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase px-2 py-1 border ${
                          isModal
                            ? "text-[#38bdf8]/60 border-[#38bdf8]/20 bg-[#38bdf8]/[0.05]"
                            : "text-white/40 border-white/12 bg-white/[0.03]"
                        }`}
                      >
                        {isModal ? "Modal" : "Legacy SOL"}
                      </span>
                      {/* Status badge */}
                      <span
                        className={`text-[8px] md:text-[9px] font-bold tracking-[0.15em] uppercase px-2 py-1 border ${
                          STATUS_STYLES[grant.status] ?? "text-white/50 border-white/15 bg-white/[0.03]"
                        }`}
                      >
                        {grant.status}
                      </span>
                      {/* Expand icon */}
                      <ChevronDown
                        size={14}
                        className={`text-white/20 transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {/* Expanded details */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 md:px-6 pb-5 md:pb-6 border-t border-white/5">
                          {isModal ? (
                            <>
                              {/* Modal compute detail grid */}
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-px mt-4 md:mt-5">
                                <Detail label="GPU" value={formatGpuType(grant.gpu_type)} />
                                <Detail
                                  label="Hours granted"
                                  value={
                                    reupCount > 0
                                      ? `${fmtHours(grant.hours_granted)} (+${reupCount} re-up${reupCount > 1 ? "s" : ""})`
                                      : fmtHours(grant.hours_granted)
                                  }
                                />
                                <Detail label="Hours used" value={fmtHours(grant.hours_used)} />
                                <Detail
                                  label="Hours remaining"
                                  value={fmtHours(grant.hours_remaining)}
                                />
                              </div>

                              {/* USD accounting */}
                              <div className="grid grid-cols-3 gap-px mt-px">
                                <Detail
                                  label="Credit"
                                  value={fmtUsd(
                                    (toNum(grant.initial_credit_usd) ?? 0) +
                                      (toNum(grant.reup_credit_usd) ?? 0)
                                  )}
                                />
                                <Detail label="Spent" value={fmtUsd(grant.spent_usd)} />
                                <Detail
                                  label="Remaining"
                                  value={fmtUsd(grant.remaining_usd)}
                                  accent="text-[#39ff14]/60"
                                />
                              </div>

                              {/* Delivery updates */}
                              <div className="flex flex-wrap gap-6 mt-4 text-[10px] text-white/25">
                                <span>
                                  Delivery updates{" "}
                                  <span className="text-white/40">{deliveryCount}</span>
                                </span>
                                {grant.latest_delivery_status && (
                                  <span>
                                    Latest{" "}
                                    <span className="text-white/40">
                                      {grant.latest_delivery_status}
                                    </span>
                                  </span>
                                )}
                                {grant.compute_activated_at && (
                                  <span>
                                    Activated{" "}
                                    <span className="text-[#39ff14]/40">
                                      {formatDate(grant.compute_activated_at)}
                                    </span>
                                  </span>
                                )}
                                {grant.compute_depleted_at && (
                                  <span>
                                    Depleted{" "}
                                    <span className="text-[#fbbf24]/40">
                                      {formatDate(grant.compute_depleted_at)}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              {/* Legacy SOL detail grid */}
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-px mt-4 md:mt-5">
                                <Detail label="GPU" value={formatGpuType(grant.gpu_type)} />
                                <Detail
                                  label="Recommended hours"
                                  value={fmtHours(grant.recommended_hours)}
                                />
                                {toNum(grant.gpu_rate_usd) !== null && (
                                  <Detail
                                    label="Rate"
                                    value={`${fmtUsd(grant.gpu_rate_usd)}/hr`}
                                  />
                                )}
                                <Detail label="Total cost" value={fmtUsd(grant.total_cost_usd)} />
                              </div>

                              {/* Dates */}
                              <div className="flex gap-6 mt-4 text-[10px] text-white/25">
                                <span>
                                  Applied{" "}
                                  <span className="text-white/40">
                                    {formatDate(grant.created_at)}
                                  </span>
                                </span>
                                {grant.approved_at && (
                                  <span>
                                    Approved{" "}
                                    <span className="text-[#39ff14]/40">
                                      {formatDate(grant.approved_at)}
                                    </span>
                                  </span>
                                )}
                                {grant.paid_at && (
                                  <span>
                                    Paid{" "}
                                    <span className="text-[#39ff14]/40">
                                      {formatDate(grant.paid_at)}
                                    </span>
                                  </span>
                                )}
                              </div>

                              {/* Transaction info */}
                              {grant.tx_signature && (
                                <div className="mt-3 text-[10px]">
                                  <span className="text-white/25">Tx: </span>
                                  <a
                                    href={`https://solscan.io/tx/${grant.tx_signature}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-white/40 hover:text-[#39ff14]/60 underline break-all"
                                  >
                                    {grant.tx_signature.slice(0, 20)}...
                                    <ExternalLink size={9} className="inline ml-1" />
                                  </a>
                                </div>
                              )}
                            </>
                          )}

                          {/* Application content */}
                          {grant.thread_content && (
                            <div className="mt-5 md:mt-6">
                              <p className="text-[8px] font-bold tracking-[0.25em] uppercase text-white/20 mb-3">
                                Application
                              </p>
                              <div className="text-[11px] md:text-xs leading-relaxed text-white/45 border-l-2 border-white/8 pl-4 whitespace-pre-wrap">
                                {grant.thread_content
                                  .replace(/^\*\*(.+?)\*\*\n*/, "")
                                  .trim()}
                              </div>
                            </div>
                          )}

                          {/* Public response — reasoning is deliberately never exposed */}
                          {grant.public_response && (
                            <div className="mt-5 md:mt-6">
                              <p className="text-[8px] font-bold tracking-[0.25em] uppercase text-white/20 mb-3">
                                Response
                              </p>
                              <div className="border-l-2 border-[#39ff14]/20 pl-4">
                                <p className="text-[11px] md:text-xs leading-relaxed text-white/55 whitespace-pre-wrap">
                                  {grant.public_response}
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Attachments */}
                          {attachments.length > 0 && (
                            <div className="mt-5 md:mt-6">
                              <p className="text-[8px] font-bold tracking-[0.25em] uppercase text-white/20 mb-3">
                                Attachments
                              </p>
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                {attachments.map((att, i) =>
                                  /\.(mp4|webm|mov)$/i.test(att.filename) ? (
                                    <video
                                      key={i}
                                      src={att.url}
                                      controls
                                      muted
                                      playsInline
                                      className="w-full rounded border border-white/8 bg-black"
                                    />
                                  ) : (
                                    <a
                                      key={i}
                                      href={att.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="block"
                                    >
                                      <img
                                        src={att.url}
                                        alt={att.filename}
                                        className="w-full rounded border border-white/8 bg-white/[0.02] hover:border-white/20 transition-colors"
                                      />
                                    </a>
                                  )
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>

          {/* CTA */}
          {!loading && (
            <section className="mt-10 md:mt-16">
              <a
                href="https://discord.gg/kEqEbsAb8Q"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 md:px-6 py-2.5 md:py-3 bg-[#39ff14]/15 border border-[#39ff14]/30 text-[#39ff14] text-xs md:text-sm hover:bg-[#39ff14]/25 transition-colors shadow-[0_0_20px_rgba(57,255,20,0.05)]"
              >
                Request Compute <ExternalLink size={14} />
              </a>
              <p className="text-[11px] md:text-xs text-white/35 mt-2 md:mt-3 max-w-sm leading-5">
                Apply in Discord &rarr; AI reviews &rarr; SSH into your Modal GPU Sandbox in minutes.
              </p>
            </section>
          )}
        </div>

        {/* Footer */}
        <footer className="border-t border-white/8 px-5 md:px-10 py-3 md:py-4 flex justify-between items-center text-[10px] uppercase tracking-[0.15em] text-white/30">
          <span>&copy; 2026 ArtCompute</span>
          <span>
            A{" "}
            <a
              href="https://banodoco.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-[#39ff14]/40"
            >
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

function Detail({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="bg-white/[0.02] p-3">
      <p className="text-[8px] font-bold tracking-[0.15em] uppercase text-white/25">{label}</p>
      <p className={`text-[11px] mt-1 ${accent ?? "text-white/60"}`}>{value}</p>
    </div>
  );
}
