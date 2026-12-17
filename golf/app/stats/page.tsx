"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type ARound,
  SG_CATEGORIES,
  career,
  clearAll,
  clubDistances,
  clubName,
  getMeta,
  loadRounds,
  parseFiles,
  roundStats,
  saveParsed,
  setMeta,
} from "@/lib/arccos";
import { matchCourse } from "@/lib/match";

const RANGES = [
  { label: "All rounds", n: Infinity },
  { label: "Last 20", n: 20 },
  { label: "Last 10", n: 10 },
  { label: "Last 5", n: 5 },
];

const signed = (n: number, digits = 1) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(digits);
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

export default function StatsPage() {
  const router = useRouter();
  const [rounds, setRounds] = useState<ARound[] | null>(null);
  const [range, setRange] = useState(Infinity);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [names, setNames] = useState<Record<number, string>>({});
  const [opening, setOpening] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadRounds().then(setRounds, () => setRounds([]));
    getMeta<Record<number, string>>("clubNames", {}).then(setNames, () => undefined);
  }, []);

  // `webkitdirectory` isn't in React's input types, so set it on the element.
  useEffect(() => {
    folderRef.current?.setAttribute("webkitdirectory", "");
  }, [rounds]);

  async function importFiles(list: FileList | File[] | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setBusy(true);
    setMessage(null);
    try {
      const parsed = await parseFiles(files);
      if (!parsed.rounds.length && !parsed.summaries.length) {
        setMessage({
          error: true,
          text: "None of those files looked like Arccos round exports. Choose the exporter's data folder, or its round_*.json files.",
        });
        return;
      }
      await saveParsed(parsed);
      const all = await loadRounds();
      setRounds(all);
      const parts = [];
      if (parsed.rounds.length) parts.push(`Imported ${parsed.rounds.length} ${parsed.rounds.length === 1 ? "round" : "rounds"}.`);
      else parts.push("Read the round list, but no shot files. Add the round_*.json files to see rounds.");
      if (parsed.skipped.length) parts.push(`Skipped ${parsed.skipped.length} other ${parsed.skipped.length === 1 ? "file" : "files"}.`);
      setMessage({ text: parts.join(" ") });
    } catch {
      setMessage({ error: true, text: "Couldn't save the rounds in this browser. Private browsing can block storage." });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
      if (folderRef.current) folderRef.current.value = "";
    }
  }

  async function removeAll() {
    if (!confirm("Delete all imported Arccos rounds from this browser?")) return;
    await clearAll();
    setRounds([]);
    setNames({});
    setMessage({ text: "Arccos data deleted from this browser." });
  }

  async function openCourse(r: ARound) {
    setOpening(r.id);
    setMessage(null);
    const id = await matchCourse(r).catch(() => null);
    setOpening(null);
    if (id) router.push(`/course/${id}?round=${r.id}`);
    else setMessage({ error: true, text: `Couldn't find “${r.courseName}” in the course database.` });
  }

  function rename(type: number, value: string) {
    const next = { ...names, [type]: value };
    if (!value.trim()) delete next[type];
    setNames(next);
    setMeta("clubNames", next).catch(() => undefined);
  }

  const shown = useMemo(() => (rounds ?? []).slice(0, range), [rounds, range]);
  const totals = useMemo(() => career(shown), [shown]);
  const clubs = useMemo(() => clubDistances(shown), [shown]);
  const sgMax = totals.sgPer18
    ? Math.max(1, ...SG_CATEGORIES.map((c) => Math.abs(totals.sgPer18![c])))
    : 1;
  const sgTotal = totals.sgPer18 ? SG_CATEGORIES.reduce((a, c) => a + totals.sgPer18![c], 0) : null;

  if (!rounds) return <p className="muted">Loading…</p>;
  const empty = rounds.length === 0;

  return (
    <>
      <header className="course-head">
        <h1>My stats</h1>
        <p className="lede">
          Bring in your Arccos rounds to see scoring, strokes gained and club distances, and
          your shots drawn on each hole map.
        </p>
      </header>

      <section className="panel" aria-labelledby="import-title">
        <div className="panel-head">
          <h2 id="import-title">{empty ? "Import from Arccos" : "Arccos data"}</h2>
          {!empty && (
            <span className="muted">
              {rounds.length} {rounds.length === 1 ? "round" : "rounds"} in this browser
            </span>
          )}
        </div>
        <div
          className={`drop${dragging ? " drop-over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            importFiles(e.dataTransfer.files);
          }}
        >
          <p>{busy ? "Reading files…" : "Drop your exported round files here, or"}</p>
          <div className="drop-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => folderRef.current?.click()}>
              Choose the data folder
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
              Choose files
            </button>
            {!empty && (
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={removeAll}>
                Delete Arccos data
              </button>
            )}
          </div>
          <input ref={folderRef} type="file" multiple hidden onChange={(e) => importFiles(e.target.files)} />
          <input ref={fileRef} type="file" multiple accept=".json,application/json" hidden onChange={(e) => importFiles(e.target.files)} />
        </div>
        {message && (
          <p className={`notice${message.error ? " notice-error" : ""}`} role="status">
            {message.text}
          </p>
        )}
        <details className="howto" open={empty}>
          <summary>How to get your rounds out of Arccos</summary>
          <ol>
            <li>
              Arccos has no export button, so use the open-source{" "}
              <a href="https://github.com/skhavari/arccos-export">arccos-export</a> tool on your
              own computer. It needs Node.js 22.18 or newer.
            </li>
            <li>
              Follow its instructions: put your Arccos sign-in in its <code>.env</code> file and
              run <code>npm run fetch-rounds</code>.
            </li>
            <li>
              It writes a <code>data</code> folder with <code>rounds.json</code> and one{" "}
              <code>round_…json</code> per round. Choose that folder above.
            </li>
          </ol>
          <p className="muted">
            Your Arccos password is only ever used by that tool on your machine. The files are
            read here in your browser and are not uploaded. The tool uses an unofficial Arccos
            interface, so it may stop working if Arccos changes it.
          </p>
        </details>
      </section>

      {!empty && (
        <>
          <div className="range" role="group" aria-label="Rounds to include">
            {RANGES.filter((r) => r.n === Infinity || r.n < rounds.length).map((r) => (
              <button
                key={r.label}
                type="button"
                className="chip"
                aria-pressed={range === r.n}
                onClick={() => setRange(r.n)}
              >
                {r.label}
              </button>
            ))}
          </div>

          <dl className="tiles">
            <Tile label="Rounds" value={String(totals.rounds)} />
            <Tile label="Scoring average" value={totals.scoringAvg?.toFixed(1) ?? "—"} note="18-hole rounds" />
            <Tile label="Greens in regulation" value={totals.girPct != null ? `${totals.girPct.toFixed(0)}%` : "—"} />
            <Tile label="Fairways hit" value={totals.fwPct != null ? `${totals.fwPct.toFixed(0)}%` : "—"} />
            <Tile label="Putts" value={totals.puttsPer18?.toFixed(1) ?? "—"} note="per 18 holes" />
            <Tile label="Penalties" value={totals.penaltiesPer18?.toFixed(1) ?? "—"} note="per 18 holes" />
          </dl>

          <section className="panel" aria-labelledby="sg-title">
            <div className="panel-head">
              <h2 id="sg-title">Strokes gained</h2>
              {sgTotal != null && (
                <span>
                  Total <b>{signed(sgTotal)}</b> per 18 holes
                </span>
              )}
            </div>
            {totals.sgPer18 ? (
              <>
                <div className="sg" role="table" aria-label="Strokes gained per 18 holes by part of the game">
                  {SG_CATEGORIES.map((c) => {
                    const v = totals.sgPer18![c];
                    const pct = (Math.abs(v) / sgMax) * 50;
                    return (
                      <div className="sg-row" role="row" key={c} title={`${c}: ${signed(v, 2)} strokes per 18 holes`}>
                        <span className="sg-label" role="rowheader">{c}</span>
                        <span className="sg-track" aria-hidden="true">
                          <span
                            className={`sg-bar ${v >= 0 ? "sg-pos" : "sg-neg"}`}
                            style={v >= 0 ? { left: "50%", width: `${pct}%` } : { right: "50%", width: `${pct}%` }}
                          />
                        </span>
                        <span className="sg-value" role="cell">{signed(v)}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="muted small">
                  Strokes per 18 holes against a PGA Tour player from the same spots, so negative
                  numbers are normal; compare the four parts with each other. This is an estimate
                  worked out here from your shot positions over {totals.sgRounds}{" "}
                  {totals.sgRounds === 1 ? "round" : "rounds"}. It is not Arccos's own strokes
                  gained, and putting is the least reliable part because phone GPS is coarse on
                  the green.
                </p>
              </>
            ) : (
              <p className="muted">These rounds don't have the shot positions needed for strokes gained.</p>
            )}
          </section>

          <section className="panel" aria-labelledby="clubs-title">
            <div className="panel-head">
              <h2 id="clubs-title">Club distances</h2>
            </div>
            {clubs.length ? (
              <>
                <div className="table-scroll">
                  <table className="data">
                    <thead>
                      <tr>
                        <th scope="col">Club</th>
                        <th scope="col" className="num">Typical</th>
                        <th scope="col" className="num">Good one</th>
                        <th scope="col" className="num">Longest</th>
                        <th scope="col" className="num">Shots</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clubs.map((c) => (
                        <tr key={c.type}>
                          <th scope="row">
                            <input
                              className="club-name"
                              value={names[c.type] ?? ""}
                              placeholder={clubName(c.type)}
                              aria-label={`Name for ${clubName(c.type, names)}`}
                              onChange={(e) => rename(c.type, e.target.value)}
                            />
                          </th>
                          <td className="num strong">{Math.round(c.typical)} yd</td>
                          <td className="num">{Math.round(c.good)} yd</td>
                          <td className="num">{Math.round(c.longest)} yd</td>
                          <td className="num muted">{c.shots}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="muted small">
                  Typical is your median full shot; a good one is better than three in four.
                  Shots inside 50 yards, putts and penalty shots are left out. If a club is
                  labelled wrongly, type over its name.
                </p>
              </>
            ) : (
              <p className="muted">Not enough tracked shots yet.</p>
            )}
          </section>

          <section className="panel" aria-labelledby="rounds-title">
            <div className="panel-head">
              <h2 id="rounds-title">Rounds</h2>
            </div>
            <div className="table-scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Course</th>
                    <th scope="col" className="num">Score</th>
                    <th scope="col" className="num">Putts</th>
                    <th scope="col" className="num">Greens</th>
                    <th scope="col" className="num">Fairways</th>
                    <th scope="col" className="num">Strokes gained</th>
                    <th scope="col"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const s = roundStats(r);
                    return (
                      <tr key={r.id}>
                        <td className="nowrap">{fmtDate(r.date)}</td>
                        <th scope="row">{r.courseName}</th>
                        <td className="num strong">
                          {s.score}
                          {s.toPar != null && <span className="muted"> ({s.toPar === 0 ? "E" : signed(s.toPar, 0)})</span>}
                          {s.holes !== 18 && <span className="muted"> · {s.holes} holes</span>}
                        </td>
                        <td className="num">{s.putts}</td>
                        <td className="num">{s.gir}/{s.holes}</td>
                        <td className="num">{s.fwChances ? `${s.fwHit}/${s.fwChances}` : "—"}</td>
                        <td className="num">{s.sgTotal != null ? signed(s.sgTotal) : "—"}</td>
                        <td className="num">
                          <button type="button" className="btn btn-small" disabled={opening != null} onClick={() => openCourse(r)}>
                            {opening === r.id ? "Finding…" : "See on course"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="tile">
      <dt>{label}</dt>
      <dd>{value}</dd>
      {note && <span className="muted small">{note}</span>}
    </div>
  );
}
