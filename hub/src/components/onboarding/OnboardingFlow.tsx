"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from '@/components/ui/button'
import { uploadMedia } from "@/lib/uploadMedia";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronRight, Loader2, Upload, Users, MessageCircle, ChartNoAxesCombined } from "lucide-react";
import {
  SuggestedUsers,
  type SuggestedUser,
} from "@/components/social/SuggestedUsers";
import { trackProductEvent } from "@/lib/productAnalytics";
import { Switch } from "@/components/ui/Switch";
import { FavoritePicker } from "@/components/profile/FavoritePicker";
import { normalizeFavoritePlayers, type FavoritePlayer } from "@/lib/sportFavorites";
import { MLB_HIBERNATING } from "@/lib/mlbOffseason";
import { SafeImage } from "@/components/ui/SafeImage";
import { SPORTSBOOKS, canonicalSportsbook } from "@/lib/sportsbooks";
import { BookLogo } from "@/components/BookLogo";
import { SiteInput } from '@/components/ui/SiteInput';
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo';
import { sportLogoUrl } from '@/lib/sportLogos';

const STEPS = [
  "Welcome",
  "Profile",
  "Photo",
  "Teams",
  "Privacy",
  "Alerts",
  "Follow",
  "Done",
];
const SPORTS = ["MLB", "NFL", "NBA", "NHL", "Soccer", "MMA"];
const CONTENT_INTERESTS = [
  ["research", "Research"],
  ["picks", "Picks"],
  ["live-games", "Live games"],
  ["community", "Community"],
  ["creators", "Creators"],
  ["results", "Results"],
] as const;
const MARKET_INTERESTS = [
  ["moneyline", "Game lines"],
  ["player-props", "Player props"],
  ["milestones", "Ladders"],
  ["first-score", "First score"],
  ["live", "Live markets"],
  ["matrices", "Matrices"],
] as const;

const slide = {
  enter: { opacity: 0, x: 16 },
  center: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -16 },
};

type SuggestedGroup = { id: string; slug: string; name: string; description?: string | null; avatar_url?: string | null; emoji?: string | null; member_count?: number | null };

export function OnboardingFlow({
  userId,
  initialProfile,
  accountType,
  suggestedUsers,
  suggestedGroups,
  allowNba = true,
}: {
  userId: string;
  initialProfile: any;
  accountType: "user" | "creator";
  suggestedUsers: SuggestedUser[];
  suggestedGroups: SuggestedGroup[];
  allowNba?: boolean;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(
    initialProfile?.display_name ?? "",
  );
  const [bio, setBio] = useState(initialProfile?.bio ?? "");
  const [books,setBooks]=useState<string[]>(()=>[...new Set((initialProfile?.sportsbooks??[]).map(canonicalSportsbook) as string[])].filter(key=>SPORTSBOOKS.some(book=>book.key===key)));
  const [avatarUrl, setAvatarUrl] = useState(initialProfile?.avatar_url ?? "");
  const [bannerUrl, setBannerUrl] = useState(initialProfile?.banner_url ?? "");
  const [favoritePlayers, setFavoritePlayers] = useState<FavoritePlayer[]>(() => normalizeFavoritePlayers(initialProfile?.favorite_players));
  const [destination, setDestination] = useState<"feed" | "pricing" | "connections">("feed");
  const [teams, setTeams] = useState<string[]>(
    initialProfile?.favorite_teams ?? [],
  );
  const [sports, setSports] = useState<string[]>(
    initialProfile?.favorite_sports ?? [],
  );
  const [contentMix, setContentMix] = useState<string[]>(
    initialProfile?.interest_settings?.content_mix ?? [
      "research",
      "picks",
      "live-games",
    ],
  );
  const [marketFocus, setMarketFocus] = useState<string[]>(
    initialProfile?.interest_settings?.market_focus ?? [
      "player-props",
      "milestones",
    ],
  );
  // Same two toggles/copy as Settings > Privacy (PrivacySettingsForm) — new
  // members had no way to know these existed at all before this step, since
  // nothing pointed them at Settings unless they went looking on their own.
  const [isPrivate, setIsPrivate] = useState(
    initialProfile?.is_private ?? false,
  );
  const [hideWinRate, setHideWinRate] = useState(
    initialProfile?.hide_win_rate ?? false,
  );
  const [alerts, setAlerts] = useState<Record<string, boolean>>({
    lineup_confirmed:
      initialProfile?.notification_settings?.lineup_confirmed ?? true,
    new_pick: initialProfile?.notification_settings?.new_pick ?? true,
    pick_result: initialProfile?.notification_settings?.pick_result ?? true,
    dm: initialProfile?.notification_settings?.dm ?? true,
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const draftReady = useRef(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const draftKey = `slipsurge:onboarding:${userId}`;

  useEffect(() => {
    let active = true;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const draft = JSON.parse(saved) as {
          step?: number;
          displayName?: string;
          bio?: string;
          books?: string[];
          avatarUrl?: string;
          bannerUrl?: string;
          favoritePlayers?: FavoritePlayer[];
          destination?: "feed" | "pricing" | "connections";
          teams?: string[];
          sports?: string[];
          contentMix?: string[];
          marketFocus?: string[];
          isPrivate?: boolean;
          hideWinRate?: boolean;
          alerts?: Record<string, boolean>;
        };
        queueMicrotask(() => {
          if (!active) return;
          if (Number.isInteger(draft.step))
            setStep(Math.max(0, Math.min(STEPS.length - 1, draft.step!)));
          if (typeof draft.displayName === "string")
            setDisplayName(draft.displayName);
          if (typeof draft.bio === "string") setBio(draft.bio);
          if(Array.isArray(draft.books))setBooks([...new Set(draft.books)].filter(key=>SPORTSBOOKS.some(book=>book.key===key)));
          if (typeof draft.avatarUrl === "string")
            setAvatarUrl(draft.avatarUrl);
          if (typeof draft.bannerUrl === "string")
            setBannerUrl(draft.bannerUrl);
          if (Array.isArray(draft.favoritePlayers))
            setFavoritePlayers(normalizeFavoritePlayers(draft.favoritePlayers));
          if (draft.destination === "feed" || draft.destination === "pricing" || draft.destination === "connections")
            setDestination(draft.destination);
          if (Array.isArray(draft.teams))
            setTeams(draft.teams.filter((value) => typeof value === "string"));
          if (Array.isArray(draft.sports))
            setSports(
              draft.sports.filter((value) => typeof value === "string"),
            );
          if (Array.isArray(draft.contentMix))
            setContentMix(
              draft.contentMix.filter((value) => typeof value === "string"),
            );
          if (Array.isArray(draft.marketFocus))
            setMarketFocus(
              draft.marketFocus.filter((value) => typeof value === "string"),
            );
          if (typeof draft.isPrivate === "boolean")
            setIsPrivate(draft.isPrivate);
          if (typeof draft.hideWinRate === "boolean")
            setHideWinRate(draft.hideWinRate);
          if (draft.alerts && typeof draft.alerts === "object")
            setAlerts((current) => ({ ...current, ...draft.alerts }));
          draftReady.current = true;
          setDraftLoaded(true);
        });
        return () => {
          active = false;
        };
      }
    } catch {
      try { localStorage.removeItem(draftKey); } catch { /* Storage may be unavailable. */ }
    }
    queueMicrotask(() => {
      if (!active) return;
      draftReady.current = true;
      setDraftLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [draftKey]);

  useEffect(() => {
    if (!draftReady.current) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          step,
          displayName,
          bio,
          avatarUrl,
          bannerUrl,
          favoritePlayers,
          destination,
          teams,
          sports,
          contentMix,
          marketFocus,
          books,
          isPrivate,
          hideWinRate,
          alerts,
        }),
      );
    } catch {
      /* storage may be unavailable */
    }
  }, [
    alerts,
    avatarUrl,
    bannerUrl,
    bio,
    books,
    contentMix,
    destination,
    displayName,
    draftKey,
    favoritePlayers,
    hideWinRate,
    isPrivate,
    marketFocus,
    sports,
    step,
    teams,
  ]);

  function toggleSport(sport: string) {
    setSports((prev) =>
      prev.includes(sport)
        ? prev.filter((value) => value !== sport)
        : [...prev, sport],
    );
  }

  function toggleInterest(
    value: string,
    current: string[],
    setCurrent: (next: string[]) => void,
  ) {
    setCurrent(
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  async function uploadAvatar(file: File) {
    setError("");
    setUploading(true);
    try {
      const result = await uploadMedia(file, "avatars");
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setAvatarUrl(result.publicUrl);
    } catch {
      setError("Upload failed. Try again.");
    } finally {
      setUploading(false);
    }
  }

  async function uploadBanner(file: File) {
    setError("");
    setBannerUploading(true);
    try {
      const result = await uploadMedia(file, "banners");
      if ("error" in result) { setError(result.error); return; }
      setBannerUrl(result.publicUrl);
    } catch {
      setError("Upload failed. Try again.");
    } finally {
      setBannerUploading(false);
    }
  }

  async function finish() {
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/account/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          bio,
          avatarUrl,
          bannerUrl,
          favoritePlayers,
          teams,
          sports,
          contentMix,
          marketFocus,
          books,
          isPrivate,
          hideWinRate,
          alerts,
        }),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
        };
        if (response.status === 401 || result.code === "SESSION_EXPIRED") {
          router.replace("/auth/login?next=/onboarding");
          return;
        }
        throw new Error(result.code || "ONBOARDING_SAVE_FAILED");
      }
      localStorage.removeItem(draftKey);
      fetch("/api/onboarding/notify-welcome", {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
      trackProductEvent("onboarding_completed", {
        account_type: accountType,
        favorite_team_count: teams.length,
        favorite_sport_count: sports.length,
      });
      if (destination === "pricing") { window.location.replace("/pricing"); return; }
      if (destination === "connections") { window.location.replace("/settings/connections"); return; }
      window.location.replace("/feed");
    } catch {
      setSaving(false);
      // Keep the public recovery copy stable: setError('We could not save your profile.
      setError(
        "We could not save your profile. Check your connection and try again.",
      );
    }
  }

  const initials = (displayName ||
    initialProfile?.username ||
    "?")[0]?.toUpperCase();

  if (!draftLoaded) return <div className="ss-onboarding-card" role="status" aria-label="Loading account setup"><p className="ss-onboarding-lead">Preparing your setup…</p></div>;

  return (
    <>
      <div className="ss-onboarding-card" data-beui-block="onboarding-steps">
        <Link href="/" className="ss-onboarding-brand" aria-label="SlipSurge home"><SlipSurgeLogo width={160} decorative /></Link>
        {/* Progress */}
        <div className="ss-onboarding-progress">
          <div className="ss-onboarding-progress-copy">
            <span>Account setup</span>
            <strong>{STEPS[step]}</strong>
            <small>
              Step {step + 1} of {STEPS.length}
            </small>
          </div>
          <div
            className="ss-onboarding-progress-track"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={step + 1}
            aria-label={`Onboarding: ${STEPS[step]}`}
          >
            {STEPS.map((s, i) => (
              <div
                key={s}
                className="ss-onboarding-progress-step"
                data-state={
                  i < step ? "complete" : i === step ? "current" : "upcoming"
                }
              >
                <div className="ss-onboarding-progress-dot">
                  {i < step ? <Check size={12} /> : i + 1}
                </div>
                {i < STEPS.length - 1 && (
                  <div className="ss-onboarding-progress-line" />
                )}
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="ss-onboarding-alert">
            {error}
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            className="ss-onboarding-stage"
            key={step}
            variants={slide}
            initial={reduce ? false : "enter"}
            animate="center"
            exit={reduce ? undefined : "exit"}
            transition={reduce ? { duration: 0 } : { duration: .28, ease: [.16, 1, .3, 1] }}
          >
            {step === 0 && (
              <div className="ss-onboarding-screen is-centered">
                <div>
                  <h1>
                    Set up <span>SlipSurge</span>
                  </h1>
                  <p className="ss-onboarding-lead">
                    {accountType === "creator"
                      ? "Set up your creator profile and share your picks."
                      : "Choose your sports and personalize your feed."}
                  </p>
                </div>
                <div className="ss-onboarding-benefits">
                  {[
                    { icon: Users, label: "Follow members" },
                    { icon: MessageCircle, label: "Share picks" },
                    { icon: ChartNoAxesCombined, label: "Track your record" },
                  ].map((f) => (
                    <div key={f.label} className="ss-onboarding-benefit">
                      <f.icon size={20} aria-hidden="true" />
                      <span>{f.label}</span>
                    </div>
                  ))}
                </div>
                <Button variant="ghost"
                  onClick={() => setStep(1)}
                  className="ss-onboarding-primary"
                >
                  Get Started <ChevronRight size={16} />
                </Button>
              </div>
            )}

            {step === 1 && (
              <div className="ss-onboarding-screen">
                <StepHeading
                  title="Your Profile"
                  copy="How should others know you?"
                />
                <div className="ss-onboarding-fields">
                  <label>
                    <span>Display Name</span>
                    <SiteInput
                      value={displayName}
                      maxLength={60}
                      autoComplete="name"
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name or handle"
                      className="ss-input"
                    />
                  </label>
                  <label>
                    <span>Bio</span>
                    <textarea
                      value={bio}
                      maxLength={280}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell people who you are — your record, strategy, teams you follow…"
                      rows={3}
                      className="ss-input"
                    />
                  </label>
                </div>
                <StepNav onBack={() => setStep(0)} onNext={() => setStep(2)} />
              </div>
            )}

            {step === 2 && (
              <div className="ss-onboarding-screen">
                <StepHeading
                  title="Make It Yours"
                  copy="Your avatar and banner travel with you across the feed, messages, and communities."
                />
                <div className="ss-onboarding-profile-preview">
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) uploadBanner(file);
                      event.target.value = "";
                    }}
                  />
                  <Button variant="ghost" type="button" onClick={() => bannerInputRef.current?.click()} disabled={bannerUploading} className="ss-onboarding-banner" aria-label="Upload profile banner">
                    <SafeImage src={bannerUrl} alt="" className="h-full w-full object-cover" fallback={<span>{bannerUploading ? "Uploading…" : "Add a banner"}</span>} />
                    <span className="ss-onboarding-banner-action"><Upload size={14}/>{bannerUrl ? "Change" : "Upload"}</span>
                  </Button>
                  <div className="ss-onboarding-photo">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadAvatar(f);
                      e.target.value = "";
                    }}
                  />
                  <Button variant="ghost"
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploading}
                    className="ss-onboarding-avatar group"
                  >
                    {avatarUrl ? (
                      <Image
                        src={avatarUrl}
                        alt=""
                        fill
                        sizes="112px"
                        className="object-cover"
                      />
                    ) : (
                      initials
                    )}
                    <div className="ss-onboarding-avatar-overlay">
                      {uploading ? (
                        <Loader2
                          size={22}
                          className="animate-spin"
                          color="var(--text-1)"
                        />
                      ) : (
                        <Upload size={22} color="var(--text-1)" />
                      )}
                    </div>
                  </Button>
                  <Button variant="ghost"
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploading}
                    className="ss-onboarding-upload"
                  >
                    {uploading
                      ? "Uploading…"
                      : avatarUrl
                        ? "Change photo"
                        : "Upload a photo"}
                  </Button>
                </div>
                </div>
                <StepNav
                  onBack={() => setStep(1)}
                  onNext={() => setStep(3)}
                  nextLabel={avatarUrl || bannerUrl ? "Next" : "Skip for now"}
                />
              </div>
            )}

            {step === 3 && (
              <div className="ss-onboarding-screen">
                <StepHeading
                  title="Your Sports"
                  copy="Choose what you follow. You can refine this anytime."
                />
                <div className="ss-onboarding-sports">
                  {SPORTS.filter((sport) => (allowNba || sport !== "NBA") && (!MLB_HIBERNATING || initialProfile?.account_type === "admin" || sport !== "MLB")).map((sport) => (
                    <Button variant="ghost"
                      key={sport}
                      type="button"
                      aria-pressed={sports.includes(sport)}
                      className={sports.includes(sport) ? "is-selected" : ""}
                      onClick={() => toggleSport(sport)}
                    >
                      <SafeImage src={sportLogoUrl(sport)} alt="" width={20} height={20} />{sport}{sports.includes(sport) && <Check size={12} />}
                    </Button>
                  ))}
                </div>
                <FavoritePicker teams={teams} players={favoritePlayers} sports={sports} allowNba={allowNba} onTeamsChange={setTeams} onPlayersChange={setFavoritePlayers}/>
                <details className="ss-onboarding-book-picker">
                  <summary>Sportsbooks you use <span>{books.length?`${books.length} selected`:'Choose your defaults'}</span></summary>
                  <div className="ss-onboarding-sports" role="group" aria-label="Your sportsbooks">
                    {SPORTSBOOKS.map(book=><Button variant="ghost" key={book.key} type="button" aria-pressed={books.includes(book.key)} className={books.includes(book.key)?'is-selected':''} onClick={()=>setBooks(current=>current.includes(book.key)?current.filter(key=>key!==book.key):[...current,book.key])}><BookLogo vendor={book.key} size={22}/>{book.label}{books.includes(book.key)&&<Check size={14}/>}</Button>)}
                  </div>
                </details>
                <div>
                  <p className="ss-onboarding-kicker">
                    What should lead your home?
                  </p>
                  <div className="ss-onboarding-sports">
                    {CONTENT_INTERESTS.map(([value, label]) => (
                      <Button variant="ghost"
                        key={value}
                        type="button"
                        aria-pressed={contentMix.includes(value)}
                        className={
                          contentMix.includes(value) ? "is-selected" : ""
                        }
                        onClick={() =>
                          toggleInterest(value, contentMix, setContentMix)
                        }
                      >
                        {contentMix.includes(value) && <Check size={12} />}{" "}
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="ss-onboarding-kicker">Markets you follow</p>
                  <div className="ss-onboarding-sports">
                    {MARKET_INTERESTS.map(([value, label]) => (
                      <Button variant="ghost"
                        key={value}
                        type="button"
                        aria-pressed={marketFocus.includes(value)}
                        className={
                          marketFocus.includes(value) ? "is-selected" : ""
                        }
                        onClick={() =>
                          toggleInterest(value, marketFocus, setMarketFocus)
                        }
                      >
                        {marketFocus.includes(value) && <Check size={12} />}{" "}
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                <StepNav
                  onBack={() => setStep(2)}
                  onNext={() => setStep(4)}
                  nextLabel={
                    sports.length || teams.length ? "Next" : "Skip for now"
                  }
                />
              </div>
            )}

            {step === 4 && (
              <div className="ss-onboarding-screen">
                <StepHeading
                  title="Your Privacy"
                  copy="You’re in control of what others can see. Change these anytime in Settings."
                />
                <div className="ss-onboarding-preferences">
                  {[
                    {
                      label: "Private Account",
                      desc: "Only your followers can see your posts, picks, and pick record — you're also removed from the public leaderboard. Your profile, username, and bio stay visible",
                      value: isPrivate,
                      set: setIsPrivate,
                    },
                    {
                      label: "Hide Win Rate",
                      desc: "Hide your pick record and win rate from your public profile",
                      value: hideWinRate,
                      set: setHideWinRate,
                    },
                  ].map((s) => (
                    <div key={s.label}>
                      <div>
                        <strong>{s.label}</strong>
                        <p>{s.desc}</p>
                      </div>
                      <Switch
                        checked={s.value}
                        onChange={s.set}
                        ariaLabel={s.label}
                      />
                    </div>
                  ))}
                </div>
                <StepNav onBack={() => setStep(3)} onNext={() => setStep(5)} />
              </div>
            )}

            {step === 5 && (
              <div className="ss-onboarding-screen">
                <StepHeading
                  title="Choose Your Alerts"
                  copy="Keep the signals you care about. You can fine-tune delivery in Settings."
                />
                <div className="ss-onboarding-preferences">
                  {[
                    {
                      key: "lineup_confirmed",
                      label: "Lineup changes",
                      desc: "Confirmed and changed MLB lineups",
                    },
                    {
                      key: "new_pick",
                      label: "Following activity",
                      desc: "New picks from people you follow",
                    },
                    {
                      key: "pick_result",
                      label: "Pick results",
                      desc: "When a tracked pick is graded",
                    },
                    {
                      key: "dm",
                      label: "Direct messages",
                      desc: "New private messages",
                    },
                  ].filter((item) => !MLB_HIBERNATING || initialProfile?.account_type === "admin" || item.key !== "lineup_confirmed").map((item) => (
                    <div key={item.key}>
                      <div>
                        <strong>{item.label}</strong>
                        <p>{item.desc}</p>
                      </div>
                      <Switch
                        checked={alerts[item.key]}
                        onChange={(checked) =>
                          setAlerts((current) => ({
                            ...current,
                            [item.key]: checked,
                          }))
                        }
                        ariaLabel={item.label}
                      />
                    </div>
                  ))}
                </div>
                <StepNav onBack={() => setStep(4)} onNext={() => setStep(6)} />
              </div>
            )}

            {step === 6 && (
              <div className="ss-onboarding-screen">
                <StepHeading
                  title="Who to Follow"
                  copy="Follow a few to get your feed going — you can always find more later."
                />
                {suggestedUsers.length > 0 ? (
                  <div className="ss-onboarding-suggestions">
                    <SuggestedUsers
                      users={suggestedUsers}
                      currentUserId={userId}
                    />
                  </div>
                ) : (
                  <div className="ss-onboarding-empty">
                    No suggestions yet — you'll find people to follow all over
                    the app.
                  </div>
                )}
                {suggestedGroups.length > 0 && (
                  <div>
                    <p className="ss-onboarding-kicker">Communities for you</p>
                    <div className="ss-onboarding-groups">
                      {suggestedGroups.map((group) => (
                        <Link href={`/groups/${group.slug}`} key={group.id}>
                          <span className="ss-onboarding-group-avatar"><SafeImage src={group.avatar_url} alt="" className="h-full w-full object-cover" fallback={group.emoji || "👥"}/></span>
                          <span><b>{group.name}</b><small>{group.member_count ?? 0} members</small></span>
                          <Users size={15}/>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <StepNav onBack={() => setStep(5)} onNext={() => setStep(7)} />
              </div>
            )}

            {step === 7 && (
              <div className="ss-onboarding-screen is-centered">
                <div>
                  <h2>Your account is ready</h2>
                  <p className="ss-onboarding-lead">
                    {accountType === "creator"
                      ? "Your profile is ready — drop your first pick and start building your record."
                      : "Your feed is ready. Let's see what's happening."}
                  </p>
                </div>
                <div className="ss-onboarding-summary">
                  <span><b>{sports.length || "—"}</b><small>sports</small></span>
                  <span><b>{teams.length || "—"}</b><small>teams</small></span>
                  <span><b>{favoritePlayers.length || "—"}</b><small>players</small></span>
                  <span><b>{contentMix.length || "—"}</b><small>feed lanes</small></span>
                </div>
                <div className="ss-onboarding-destination" role="group" aria-label="Choose where to go next">
                  <Button variant="ghost" type="button" aria-pressed={destination === "feed"} className={destination === "feed" ? "is-selected" : ""} onClick={() => setDestination("feed")}>
                    <b>Open my feed</b><small>Start with your personalized home.</small>
                  </Button>
                  <Button variant="ghost" type="button" aria-pressed={destination === "pricing"} className={destination === "pricing" ? "is-selected" : ""} onClick={() => setDestination("pricing")}>
                    <b>Explore membership</b><small>See Free and Ultimate before entering the app.</small>
                  </Button>
                  <Button variant="ghost" type="button" aria-pressed={destination === "connections"} className={destination === "connections" ? "is-selected" : ""} onClick={() => setDestination("connections")}>
                    <b>Connect my accounts</b><small>Link Whop, Discord, or X.</small>
                  </Button>
                </div>
                <div className="ss-onboarding-nav">
                <Button variant="ghost" type="button" disabled={saving} onClick={() => setStep(6)}>Back</Button>
                <Button variant="ghost"
                  type="button"
                  onClick={finish}
                  disabled={saving}
                  className="ss-onboarding-primary"
                >
                  {saving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Saving…
                    </>
                  ) : (
                    destination === "pricing"
                      ? "Finish & See Memberships →"
                      : destination === "connections"
                        ? "Finish & Connect Accounts →"
                        : "Finish & Open My Feed →"
                  )}
                </Button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  );
}

function StepNav({
  onBack,
  onNext,
  nextLabel = "Next",
}: {
  onBack: () => void;
  onNext: () => void;
  nextLabel?: string;
}) {
  return (
    <div className="ss-onboarding-nav">
      <Button variant="ghost" type="button" onClick={onBack}>
        Back
      </Button>
      <Button variant="ghost" type="button" onClick={onNext}>
        {nextLabel} <ChevronRight size={16} />
      </Button>
    </div>
  );
}

function StepHeading({ title, copy }: { title: string; copy: string }) {
  return (
    <header className="ss-onboarding-heading">
      <h2>{title}</h2>
      <p>{copy}</p>
    </header>
  );
}
