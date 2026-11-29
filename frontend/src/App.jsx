import { useEffect, useState } from "react";
import { api } from "./api.js";
import { Video, useWebcam } from "./Webcam.jsx";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

function Message({ msg }) {
  if (!msg) return null;
  return <p className={`msg ${msg.type}`} role="status">{msg.text}</p>;
}

function TakeAttendance() {
  const { videoRef, snap } = useWebcam();
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [result, setResult] = useState(null);

  async function scan() {
    setBusy(true); setMsg(null);
    try {
      const r = await api.mark(subject, await snap());
      setResult(r);
      if (r.faces === 0) setMsg({ type: "warn", text: "No faces found. Move closer or improve the light." });
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  return (
    <section className="split">
      <div>
        <Video videoRef={videoRef} />
        <div className="row">
          <input placeholder="Subject (e.g. Maths)" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <button onClick={scan} disabled={busy}>{busy ? "Scanning…" : "Scan class"}</button>
        </div>
        <Message msg={msg} />
      </div>
      <div>
        <h2>Result</h2>
        {!result ? <p className="muted">Scan the class to see who was recognised.</p> : (
          <>
            <p>{result.faces} face(s) seen, {result.recognized.length} recognised
              {result.unrecognized > 0 && `, ${result.unrecognized} not enrolled`}.</p>
            <ul className="list">
              {result.recognized.map((s) => (
                <li key={s.roll_no}><b>{s.roll_no}</b> {s.name}
                  <span className={`tag ${s.status === "marked" ? "ok" : ""}`}>{s.status}</span></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function Students() {
  const { videoRef, snap } = useWebcam();
  const [list, setList] = useState([]);
  const [roll, setRoll] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = () => api.students().then(setList).catch((e) => setMsg({ type: "error", text: e.message }));
  useEffect(() => { load(); }, []);

  async function enroll() {
    setBusy(true); setMsg(null);
    try {
      const s = await api.addStudent(roll, name, await snap());
      setMsg({ type: "ok", text: `${s.name} enrolled.` });
      setRoll(""); setName(""); load();
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  async function remove(s) {
    if (!confirm(`Remove ${s.name} and their attendance records?`)) return;
    await api.deleteStudent(s.id); load();
  }

  return (
    <section className="split">
      <div>
        <Video videoRef={videoRef} />
        <div className="row">
          <input placeholder="Roll number" value={roll} onChange={(e) => setRoll(e.target.value)} />
          <input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <button onClick={enroll} disabled={busy || !roll || !name}>{busy ? "Enrolling…" : "Enroll student"}</button>
        </div>
        <Message msg={msg} />
      </div>
      <div>
        <h2>Enrolled ({list.length})</h2>
        {list.length === 0 ? <p className="muted">No students yet. Enroll the first one with the camera.</p> : (
          <ul className="list">
            {list.map((s) => (
              <li key={s.id}><b>{s.roll_no}</b> {s.name}
                <button className="link" onClick={() => remove(s)}>Remove</button></li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Records() {
  const [day, setDay] = useState(today());
  const [subject, setSubject] = useState("");
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    setMsg(null);
    api.records(day, subject.trim()).then(setRows).catch((e) => setMsg({ type: "error", text: e.message }));
  }, [day, subject]);

  return (
    <section>
      <div className="row">
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <input placeholder="Filter by subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <a className="button" href={api.exportUrl(day, subject.trim())}>Download CSV</a>
      </div>
      <Message msg={msg} />
      {rows.length === 0 ? <p className="muted">No attendance recorded for this selection.</p> : (
        <table>
          <thead><tr><th>Roll no</th><th>Name</th><th>Subject</th><th>Time</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.roll_no + r.subject}><td>{r.roll_no}</td><td>{r.name}</td><td>{r.subject}</td><td>{r.time}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

const TABS = { Attendance: TakeAttendance, Students: Students, Records: Records };

export default function App() {
  const [tab, setTab] = useState("Attendance");
  const Page = TABS[tab];
  return (
    <main>
      <header>
        <h1>Smart Attendance</h1>
        <nav>
          {Object.keys(TABS).map((t) => (
            <button key={t} className={t === tab ? "tab active" : "tab"} onClick={() => setTab(t)}>
              {t === "Attendance" ? "Take attendance" : t}
            </button>
          ))}
        </nav>
      </header>
      <Page key={tab} />
    </main>
  );
}
