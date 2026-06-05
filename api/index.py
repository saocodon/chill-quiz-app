import os
import glob
import json
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
import psycopg
from dotenv import load_dotenv
from pydantic import BaseModel
from psycopg.types.json import Jsonb

class Progress(BaseModel):
    username: str
    quiz_key: str
    current_index: int
    permutation: list[int]

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
conn = psycopg.connect(DATABASE_URL, autocommit=True)

app = FastAPI()

# Đường dẫn trỏ tới thư mục chứa các file .json
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FOLDER_PATH = os.path.join(BASE_DIR, "..", "quizzes")

# serve static folder
app.mount("/static", StaticFiles(directory="frontend"), name="static")

@app.get("/api/quizzes")
def list_quizzes():
    if not os.path.exists(FOLDER_PATH):
        return []
    # Quét các file .json thay vì .html
    files = glob.glob(os.path.join(FOLDER_PATH, "*.json"))
    return [os.path.basename(f) for f in files]

@app.get("/api/quizzes/{filename}")
def get_quiz(filename: str):
    clean_name = os.path.basename(filename)
    file_path = os.path.join(FOLDER_PATH, clean_name)
    
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Không tìm thấy bài quiz")
        
    # Đọc trực tiếp JSON từ ổ đĩa - Tốc độ bàn thờ ⚡
    with open(file_path, 'r', encoding='utf-8') as file:
        raw = json.load(file)
        
        return [
            {
                "question": q["CauHoi"],
                "options": q["CacDapAn"],
                "answer": q["DapAnDung"],
                "source": q["NguonQuiz"],
                "id": q["STT"]
            }
            for q in raw
        ]
        
@app.post("/api/progress/save")
def save_progress(progress: Progress):
    with conn.cursor() as cur:
        cur.execute("""
            INSERT INTO quiz_progress
            (username, quiz_key, current_index, permutation)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (username, quiz_key)
            DO UPDATE SET
                current_index = EXCLUDED.current_index,
                permutation = EXCLUDED.permutation,
                updated_at = now()
        """,
        (
            progress.username,
            progress.quiz_key,
            progress.current_index,
            Jsonb(progress.permutation)
        ))

        return {"ok": True}
    return {"ok": False}
    
@app.get("/api/progress/load")
def load_progress(username: str, quiz_key: str):
    with conn.cursor() as cur:
        cur.execute("""
            SELECT current_index, permutation
            FROM quiz_progress
            WHERE username=%s
              AND quiz_key=%s
        """, (username, quiz_key))

        row = cur.fetchone()

        if not row:
            return None

        return {
            "current_index": row[0],
            "permutation": row[1]
        }
    return None
    
@app.delete("/api/progress")
def delete_progress(username: str, quiz_key: str):
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                DELETE FROM quiz_progress
                WHERE username=%s
                  AND quiz_key=%s
            """, (username, quiz_key))

        return {"ok": True}
    return {"ok": False}
    
@app.get("/")
def home():
    return FileResponse(os.path.join(BASE_DIR, "..", "frontend", "index.html"))