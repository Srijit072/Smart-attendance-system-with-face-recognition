# Smart Attendance System with Face Recognition

A teacher opens the web app, points the laptop webcam at the class, and attendance is marked automatically.

```
frontend (React, :5173)  -->  backend (FastAPI + SQLite, :8000)  -->  cv-service (FastAPI + face_recognition, :8001)
```

| Folder | Job |
|---|---|
| `cv-service/` | Turns a face photo into a 128-number encoding, and matches faces in a photo against known encodings |
| `backend/` | Stores students and attendance in SQLite, exposes the REST API, exports CSV |
| `frontend/` | Teacher UI: take attendance, enroll students, view and download records |

## Run it (3 terminals)

**1. cv-service**
```bash
cd cv-service
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8001
```
> Windows: if `dlib` fails to build, run `pip install dlib-bin` first, then `pip install -r requirements.txt`.

**2. backend**
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000
```

**3. frontend**
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 and allow camera access.

## How to use
1. **Students** tab: enter roll number and name, look at the camera, click *Enroll student* (one person in frame).
2. **Take attendance** tab: type the subject, face the class toward the camera, click *Scan class*. Scan as many times as you like; nobody is marked twice for the same subject and day.
3. **Records** tab: pick a date, view who was present, download CSV.

## Notes
- Matching strictness is `TOLERANCE` in `cv-service/main.py` (lower = stricter, default 0.5).
- Face data is personal data. Don't commit the `.db` file (already in `.gitignore`) and get consent from students.
- No login yet: run it only on the teacher's laptop.
