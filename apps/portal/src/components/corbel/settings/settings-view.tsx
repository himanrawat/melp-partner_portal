"use client";

import { useCallback, useState, type SubmitEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Mail, Plus, Store, X } from "lucide-react";
import { Avatar } from "../components/avatar";
import { Segmented } from "../components/segmented";
import { EMAIL_RE, Mate, NOTIFY, ROLES, SET_TABS, SetDraft, SetTab, Shop, ZONES } from "../data/settings";
import { initialsOf } from "../lib/format";
import { CALM } from "../lib/motion";
import { Field, INPUT, Row, SetCard, Switch } from "./form-controls";
import { PalettePicker } from "./palette-picker";
import { CorbelPalette, CorbelTheme, Member } from "../types";

export function SettingsView({
  theme,
  palette,
  onTheme,
  onPalette,
  owner,
  store,
  onSave,
  toast,
  team,
}: Readonly<{
  theme: CorbelTheme;
  palette: CorbelPalette;
  onTheme: (t: CorbelTheme, el?: HTMLElement | null) => void;
  onPalette: (p: CorbelPalette) => void;
  owner: string;
  store: string;
  onSave: (v: { name: string; store: string }) => void;
  toast: (t: string) => void;
  team: readonly Member[];
}>) {
  const [tab, setTab] = useState<SetTab>("profile");
  const seed = useCallback(
    (): SetDraft => ({
      name: owner,
      email: "mara@corbelsupply.co",
      store,
      currency: "USD",
      timezone: "America/New_York",
      notify: { orders: true, stock: true, messages: true, weekly: true, marketing: false },
      shops: {
        main: { street: "118 Main Street", city: "Beacon, NY 12508", hours: "Mon–Sat, 10 AM – 6 PM" },
        harbor: { street: "4 Harbor Walk", city: "Cold Spring, NY 10516", hours: "Wed–Sun, 11 AM – 7 PM" },
      },
    }),
    [owner, store],
  );
  const [saved, setSaved] = useState<SetDraft>(seed);
  const [draft, setDraft] = useState<SetDraft>(seed);
  const [errs, setErrs] = useState<{ email?: string; store?: string }>({});
  /* a new name or store from outside (the props) resets both copies */
  const [synced, setSynced] = useState({ owner, store });
  if (synced.owner !== owner || synced.store !== store) {
    setSynced({ owner, store });
    setSaved((s) => ({ ...s, name: owner, store }));
    setDraft((d) => ({ ...d, name: owner, store }));
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof SetDraft>(k: K, v: SetDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setShop = (k: "main" | "harbor", f: keyof Shop, v: string) =>
    setDraft((d) => ({ ...d, shops: { ...d.shops, [k]: { ...d.shops[k], [f]: v } } }));

  const save = () => {
    const e: { email?: string; store?: string } = {};
    if (!EMAIL_RE.test(draft.email.trim())) e.email = "Enter an email like name@shop.com";
    if (!draft.store.trim()) e.store = "Your store needs a name";
    setErrs(e);
    if (e.email || e.store) {
      const go = e.email ? "profile" : "store";
      setTab(go);
      toast("Check the highlighted field");
      window.setTimeout(() => document.getElementById(e.email ? "cb-set-email" : "cb-set-store")?.focus(), 80);
      return;
    }
    const next = {
      ...draft,
      name: draft.name.trim() || saved.name,
      email: draft.email.trim(),
      store: draft.store.trim(),
    };
    setSaved(next);
    setDraft(next);
    onSave({ name: next.name, store: next.store });
    toast("Settings saved");
  };
  const discard = () => {
    setDraft(saved);
    setErrs({});
    toast("Changes discarded");
  };

  /* team: acts at once */
  const [mates, setMates] = useState<Mate[]>(() => [
    { name: owner, email: "mara@corbelsupply.co", role: "Owner", hue: 206 },
    ...team.slice(1).map((m, i) => ({
      name: m.name,
      email: `${m.name.split(" ")[0]?.toLowerCase() ?? "team"}@corbelsupply.co`,
      role: ROLES[[1, 2, 3, 4][i] ?? 5] ?? "Viewer",
      hue: m.hue,
    })),
  ]);
  const [matesOwner, setMatesOwner] = useState(owner);
  if (matesOwner !== owner) {
    setMatesOwner(owner);
    setMates((ms) => ms.map((m, i) => (i === 0 ? { ...m, name: owner } : m)));
  }
  const [invite, setInvite] = useState({ email: "", role: "Support" });
  const [invErr, setInvErr] = useState<string | null>(null);
  const SEATS = 10;
  const sendInvite = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = invite.email.trim().toLowerCase();
    let msg: string | null = null;
    if (!EMAIL_RE.test(v)) msg = "Enter an email like name@shop.com";
    else if (mates.some((m) => m.email.toLowerCase() === v)) msg = "That person is already on the team";
    else if (mates.length >= SEATS) msg = `Your plan has ${SEATS} seats`;
    setInvErr(msg);
    if (msg) return;
    setMates((ms) => [...ms, { name: v, email: v, role: invite.role, hue: 40 + ms.length * 47, pending: true }]);
    setInvite({ email: "", role: "Support" });
    toast(`Invite sent to ${v}`);
  };
  const pending = mates.filter((m) => m.pending).length;

  return (
    <div className="grid gap-4 pb-2">
      <div className="cb-noscroll -mx-1 overflow-x-auto px-1 py-0.5">
        <Segmented<SetTab> items={SET_TABS} value={tab} onChange={setTab} label="Settings sections" tabs />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          role="tabpanel"
          aria-label={SET_TABS.find((t) => t.id === tab)?.label}
          className="grid gap-4"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}
          transition={{ duration: 0.45, ease: CALM }}
        >
          {tab === "profile" && (
            <>
              <SetCard i={0} title="Your profile" sub="How you appear to your team and on order notes.">
                <div className="flex items-center gap-3.5">
                  <Avatar m={{ initials: initialsOf(draft.name) || "MR", name: draft.name, hue: 206 }} size={56} />
                  <span className="grid min-w-0">
                    <b className="truncate text-[16px] font-semibold">{draft.name || " "}</b>
                    <small className="cb-faint text-[12.5px]">Owner · {saved.store}</small>
                  </span>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Full name">
                    <input
                      className={INPUT}
                      value={draft.name}
                      maxLength={60}
                      autoComplete="name"
                      onChange={(e) => set("name", e.target.value)}
                    />
                  </Field>
                  <Field label="Email" err={errs.email}>
                    <input
                      id="cb-set-email"
                      className={INPUT}
                      type="email"
                      value={draft.email}
                      autoComplete="email"
                      aria-invalid={!!errs.email}
                      onChange={(e) => {
                        set("email", e.target.value);
                        if (errs.email && EMAIL_RE.test(e.target.value.trim()))
                          setErrs((x) => ({ ...x, email: undefined }));
                      }}
                    />
                  </Field>
                  <Field label="Role" hint="Only another owner can change this.">
                    <input className={`${INPUT} cb-muted`} value="Owner" readOnly aria-readonly="true" />
                  </Field>
                </div>
              </SetCard>
              <SetCard i={1} title="Appearance" sub="Applies straight away, on this device.">
                <Row title="Theme" desc="Dark is easier on the eyes in the evening.">
                  <Segmented<CorbelTheme>
                    items={[
                      { id: "light", label: "Light" },
                      { id: "dark", label: "Dark" },
                    ]}
                    value={theme}
                    label="Theme"
                    onChange={(t) =>
                      onTheme(t, document.activeElement instanceof HTMLElement ? document.activeElement : null)
                    }
                  />
                </Row>
                <div className="border-t border-(--cb-line) pt-4">
                  <Row
                    id="cb-set-pal"
                    title="Colour"
                    desc="Black and white by default. Status colours keep their meaning in every palette."
                  >
                    <PalettePicker value={palette} onChange={onPalette} />
                  </Row>
                </div>
              </SetCard>
            </>
          )}

          {tab === "store" && (
            <>
              <SetCard i={0} title="Store details" sub="Shown on receipts, invoices and the top bar.">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Store name" err={errs.store} wide>
                    <input
                      id="cb-set-store"
                      className={INPUT}
                      value={draft.store}
                      maxLength={40}
                      aria-invalid={!!errs.store}
                      onChange={(e) => {
                        set("store", e.target.value);
                        if (errs.store && e.target.value.trim()) setErrs((x) => ({ ...x, store: undefined }));
                      }}
                    />
                  </Field>
                  <Field label="Currency">
                    <select className={INPUT} value={draft.currency} onChange={(e) => set("currency", e.target.value)}>
                      <option value="USD">US dollar (USD)</option>
                      <option value="EUR">Euro (EUR)</option>
                      <option value="GBP">British pound (GBP)</option>
                    </select>
                  </Field>
                  <Field label="Time zone">
                    <select className={INPUT} value={draft.timezone} onChange={(e) => set("timezone", e.target.value)}>
                      {ZONES.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </SetCard>
              <SetCard i={1} title="Shops" sub="Where customers collect orders and walk in.">
                <div className="grid gap-4 md:grid-cols-2">
                  {(
                    [
                      ["main", "Main St shop"],
                      ["harbor", "Harbor shop"],
                    ] as const
                  ).map(([k, name]) => (
                    <fieldset
                      key={k}
                      className="grid min-w-0 gap-3 rounded-2xl bg-(--cb-glass-2) p-3.5 shadow-[inset_0_0_0_1px_var(--cb-line)]"
                    >
                      <legend className="sr-only">{name}</legend>
                      <b className="flex items-center gap-2 text-[14px] font-semibold">
                        <Store size={16} aria-hidden="true" className="cb-muted" />
                        {name}
                      </b>
                      <Field label="Street address">
                        <input
                          className={INPUT}
                          value={draft.shops[k].street}
                          onChange={(e) => setShop(k, "street", e.target.value)}
                        />
                      </Field>
                      <Field label="Town and ZIP">
                        <input
                          className={INPUT}
                          value={draft.shops[k].city}
                          onChange={(e) => setShop(k, "city", e.target.value)}
                        />
                      </Field>
                      <Field label="Opening hours">
                        <input
                          className={INPUT}
                          value={draft.shops[k].hours}
                          onChange={(e) => setShop(k, "hours", e.target.value)}
                        />
                      </Field>
                    </fieldset>
                  ))}
                </div>
              </SetCard>
            </>
          )}

          {tab === "notifications" && (
            <SetCard i={0} title="Email me about" sub="Sent to the email on your profile.">
              <ul className="m-0 grid list-none p-0">
                {NOTIFY.map((n) => (
                  <li key={n.id} className="border-b border-(--cb-line) py-3.5 first:pt-0 last:border-b-0 last:pb-0">
                    <Row title={n.label} desc={n.desc}>
                      <Switch
                        on={draft.notify[n.id]}
                        label={n.label}
                        onChange={(v) => set("notify", { ...draft.notify, [n.id]: v })}
                      />
                    </Row>
                  </li>
                ))}
              </ul>
            </SetCard>
          )}

          {tab === "team" && (
            <SetCard i={0} title="Team" sub={`${mates.length} of ${SEATS} seats used · ${pending} pending`}>
              <div
                className="cb-well h-2 overflow-hidden rounded-full"
                role="img"
                aria-label={`${mates.length} of ${SEATS} seats used`}
              >
                <motion.span
                  className="block h-full origin-left rounded-full bg-(--cb-primary)"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: mates.length / SEATS }}
                  transition={{ duration: 0.8, ease: CALM }}
                />
              </div>
              <form
                onSubmit={sendInvite}
                noValidate
                className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto] sm:items-start"
              >
                <Field label="Invite by email" err={invErr}>
                  <input
                    className={INPUT}
                    type="email"
                    placeholder="name@corbelsupply.co"
                    value={invite.email}
                    aria-invalid={!!invErr}
                    autoComplete="off"
                    onChange={(e) => {
                      setInvite((x) => ({ ...x, email: e.target.value }));
                      if (invErr) setInvErr(null);
                    }}
                  />
                </Field>
                <Field label="Role">
                  <select
                    className={INPUT}
                    value={invite.role}
                    onChange={(e) => setInvite((x) => ({ ...x, role: e.target.value }))}
                  >
                    {ROLES.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </Field>
                <button type="submit" className="cb-btn cb-btn-ink sm:mt-6.25">
                  <Plus size={16} aria-hidden="true" />
                  Invite
                </button>
              </form>
              <ul className="m-0 grid list-none gap-0 p-0">
                <AnimatePresence initial={false}>
                  {mates.map((m, i) => {
                    const you = i === 0;
                    return (
                      <motion.li
                        key={m.email}
                        layout
                        className="flex flex-wrap items-center gap-3 border-b border-(--cb-line) py-3 last:border-b-0"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, transition: { duration: 0.2 } }}
                        transition={{ duration: 0.45, ease: CALM }}
                      >
                        {m.pending ? (
                          <span
                            className="cb-well grid h-9 w-9 flex-none place-items-center rounded-full"
                            aria-hidden="true"
                          >
                            <Mail size={16} />
                          </span>
                        ) : (
                          <Avatar m={{ initials: initialsOf(m.name) || "MR", name: m.name, hue: m.hue }} size={36} />
                        )}
                        <span className="grid min-w-0 flex-1 basis-40">
                          <b className="truncate font-semibold">
                            {m.pending ? m.email : m.name}
                            {you ? (
                              <span className="cb-well ml-2 rounded-full px-2 py-0.5 text-[11px]">You</span>
                            ) : null}
                          </b>
                          <small className="cb-faint truncate text-[12.5px]">
                            {m.pending ? "Invite pending" : m.email}
                          </small>
                        </span>
                        {you ? (
                          <span className="cb-muted text-[13px] font-semibold">Owner</span>
                        ) : (
                          <span className="flex items-center gap-1.5">
                            <label>
                              <span className="sr-only">Role for {m.name}</span>
                              <select
                                className={`${INPUT} h-9 w-37.5 text-[13px]`}
                                value={m.role}
                                onChange={(e) => {
                                  const r = e.target.value;
                                  setMates((ms) => ms.map((x) => (x.email === m.email ? { ...x, role: r } : x)));
                                  toast(`${m.pending ? m.email : m.name} is now ${r}`);
                                }}
                              >
                                {ROLES.map((r) => (
                                  <option key={r}>{r}</option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              aria-label={m.pending ? `Cancel invite for ${m.email}` : `Remove ${m.name}`}
                              onClick={() => {
                                setMates((ms) => ms.filter((x) => x.email !== m.email));
                                toast(m.pending ? "Invite cancelled" : `${m.name} removed`);
                              }}
                              className="cb-muted grid h-9 w-9 place-items-center rounded-full hover:bg-(--cb-well) hover:text-(--cb-text)"
                            >
                              <X size={16} aria-hidden="true" />
                            </button>
                          </span>
                        )}
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </SetCard>
          )}
        </motion.div>
      </AnimatePresence>

      {/* the save bar: rises while the draft differs */}
      <AnimatePresence>
        {dirty && (
          <motion.div
            role="region"
            aria-label="Unsaved changes"
            className="cb-float sticky bottom-24 z-20 flex items-center gap-2 rounded-full p-1.5 pl-4 lg:bottom-3"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30, transition: { duration: 0.25 } }}
            transition={{ duration: 0.5, ease: CALM }}
          >
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">You have unsaved changes</span>
            <button type="button" className="cb-btn cb-btn-ghost cb-btn-sm" onClick={discard}>
              Discard
            </button>
            <button type="button" className="cb-btn cb-btn-ink cb-btn-sm" onClick={save}>
              Save
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
