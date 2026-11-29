const BASE = "/api";

async function request(path, options) {
  let res;
  try {
    res = await fetch(BASE + path, options);
  } catch {
    throw new Error("Cannot reach the backend. Is it running on port 8000?");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

const form = (obj) => {
  const f = new FormData();
  Object.entries(obj).forEach(([k, v]) => (k === "image" ? f.append(k, v, "frame.jpg") : f.append(k, v)));
  return f;
};

export const api = {
  students: () => request("/students"),
  addStudent: (roll_no, name, image) =>
    request("/students", { method: "POST", body: form({ roll_no, name, image }) }),
  deleteStudent: (id) => request(`/students/${id}`, { method: "DELETE" }),
  mark: (subject, image) =>
    request("/attendance/mark", { method: "POST", body: form({ subject, image }) }),
  records: (day, subject) =>
    request(`/attendance?day=${day}${subject ? `&subject=${encodeURIComponent(subject)}` : ""}`),
  exportUrl: (day, subject) =>
    `${BASE}/attendance/export?day=${day}${subject ? `&subject=${encodeURIComponent(subject)}` : ""}`,
};
