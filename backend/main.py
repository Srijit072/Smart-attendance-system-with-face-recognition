"""Backend API: students + attendance (SQLite). Calls cv-service for faces."""
import csv
import io
import json
from datetime import date, datetime

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import Column, Date, ForeignKey, Integer, String, Text, UniqueConstraint, create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

CV_URL = "http://localhost:8001"

engine = create_engine("sqlite:///attendance.db", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()


class Student(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True)
    roll_no = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=False)
    encoding = Column(Text, nullable=False)  # JSON list of 128 floats


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("student_id", "day", "subject"),)
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    day = Column(Date, nullable=False)
    time = Column(String, nullable=False)
    subject = Column(String, nullable=False, default="General")


Base.metadata.create_all(engine)

app = FastAPI(title="Attendance API")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_methods=["*"], allow_headers=["*"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


async def call_cv(path: str, image: UploadFile, data: bytes, extra: dict | None = None):
    try:
        async with httpx.AsyncClient(timeout=60) as c:
            r = await c.post(CV_URL + path, data=extra or {},
                             files={"image": (image.filename or "frame.jpg", data, "image/jpeg")})
    except httpx.HTTPError:
        raise HTTPException(502, "Face service is not running. Start cv-service on port 8001.")
    if r.status_code == 400:
        raise HTTPException(400, r.json().get("detail", "Bad image"))
    r.raise_for_status()
    return r.json()


@app.post("/students")
async def add_student(roll_no: str = Form(...), name: str = Form(...),
                      image: UploadFile = File(...), db: Session = Depends(get_db)):
    roll_no, name = roll_no.strip(), name.strip()
    if not roll_no or not name:
        raise HTTPException(400, "Roll number and name are required")
    if db.query(Student).filter_by(roll_no=roll_no).first():
        raise HTTPException(409, f"Roll number {roll_no} is already enrolled")
    result = await call_cv("/encode", image, await image.read())
    s = Student(roll_no=roll_no, name=name, encoding=json.dumps(result["encoding"]))
    db.add(s)
    db.commit()
    return {"id": s.id, "roll_no": s.roll_no, "name": s.name}


@app.get("/students")
def list_students(db: Session = Depends(get_db)):
    return [{"id": s.id, "roll_no": s.roll_no, "name": s.name}
            for s in db.query(Student).order_by(Student.roll_no)]


@app.delete("/students/{student_id}")
def delete_student(student_id: int, db: Session = Depends(get_db)):
    s = db.get(Student, student_id)
    if not s:
        raise HTTPException(404, "Student not found")
    db.query(Attendance).filter_by(student_id=student_id).delete()
    db.delete(s)
    db.commit()
    return {"deleted": student_id}


@app.post("/attendance/mark")
async def mark(image: UploadFile = File(...), subject: str = Form("General"),
               db: Session = Depends(get_db)):
    subject = subject.strip() or "General"
    students = db.query(Student).all()
    if not students:
        raise HTTPException(400, "No students enrolled yet")
    known = {str(s.id): json.loads(s.encoding) for s in students}
    result = await call_cv("/recognize", image, await image.read(), {"known": json.dumps(known)})

    today, now = date.today(), datetime.now().strftime("%H:%M:%S")
    recognized = []
    for sid in {int(m["id"]) for m in result["matches"]}:
        s = db.get(Student, sid)
        already = db.query(Attendance).filter_by(student_id=sid, day=today, subject=subject).first()
        if not already:
            db.add(Attendance(student_id=sid, day=today, time=now, subject=subject))
        recognized.append({"roll_no": s.roll_no, "name": s.name,
                           "status": "already marked" if already else "marked"})
    db.commit()
    return {"faces": result["faces"], "recognized": recognized,
            "unrecognized": result["faces"] - len(result["matches"])}


def query_records(db: Session, day: date, subject: str | None):
    q = (db.query(Attendance, Student).join(Student, Student.id == Attendance.student_id)
         .filter(Attendance.day == day))
    if subject:
        q = q.filter(Attendance.subject == subject)
    return q.order_by(Student.roll_no).all()


@app.get("/attendance")
def get_attendance(day: date, subject: str | None = None, db: Session = Depends(get_db)):
    return [{"roll_no": s.roll_no, "name": s.name, "subject": a.subject, "time": a.time}
            for a, s in query_records(db, day, subject)]


@app.get("/attendance/export")
def export_csv(day: date, subject: str | None = None, db: Session = Depends(get_db)):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Roll no", "Name", "Subject", "Date", "Time"])
    for a, s in query_records(db, day, subject):
        w.writerow([s.roll_no, s.name, a.subject, a.day.isoformat(), a.time])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f"attachment; filename=attendance_{day}.csv"})
