"""CV service: face encoding + matching. Knows nothing about the database."""
import io
import json

import face_recognition
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile

TOLERANCE = 0.5  # lower = stricter

app = FastAPI(title="CV Service")


def load(data: bytes) -> np.ndarray:
    try:
        return face_recognition.load_image_file(io.BytesIO(data))
    except Exception:
        raise HTTPException(400, "Could not read the image")


@app.post("/encode")
async def encode(image: UploadFile = File(...)):
    """One photo with exactly one face -> 128-number encoding."""
    img = load(await image.read())
    encs = face_recognition.face_encodings(img)
    if not encs:
        raise HTTPException(400, "No face found. Face the camera in good light.")
    if len(encs) > 1:
        raise HTTPException(400, "More than one face found. Only one person in frame.")
    return {"encoding": encs[0].tolist()}


@app.post("/recognize")
async def recognize(image: UploadFile = File(...), known: str = Form(...)):
    """known = JSON {"<student_id>": [128 floats], ...}. Returns matched ids."""
    known_map = json.loads(known)
    img = load(await image.read())
    locs = face_recognition.face_locations(img)
    encs = face_recognition.face_encodings(img, locs)
    if not known_map or not encs:
        return {"faces": len(encs), "matches": []}

    ids = list(known_map)
    known_arr = np.array([known_map[i] for i in ids])
    matches = []
    for enc in encs:
        dist = face_recognition.face_distance(known_arr, enc)
        best = int(np.argmin(dist))
        if dist[best] <= TOLERANCE:
            matches.append({"id": ids[best], "distance": float(dist[best])})
    return {"faces": len(encs), "matches": matches}
