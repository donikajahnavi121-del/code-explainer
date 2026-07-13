import os
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from dotenv import load_dotenv

# Load env file
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

# Import our backend business logic (to be created next)
from app.llm import analyze_code_ai, compare_code_ai, generate_docs_ai, chat_mentor_ai
from app.parser import parse_code_structure

app = FastAPI(title="CodeLens AI - Intelligent Code Understanding Assistant")

# CORS middleware to allow easy local developer access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Request Models
class AnalyzeRequest(BaseModel):
    code: str
    language: str
    level: str

class CompareRequest(BaseModel):
    code_a: str
    code_b: str
    language: str

class DocsRequest(BaseModel):
    code: str
    language: str
    doc_type: str

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    code: str
    language: str
    history: List[ChatMessage] = []

@app.post("/api/analyze")
async def analyze_endpoint(req: AnalyzeRequest):
    if not req.code.strip():
        raise HTTPException(status_code=400, detail="Code cannot be empty")
    try:
        # 1. Parse code structure using AST for static relationship graph
        ast_structure = parse_code_structure(req.code, req.language)
        
        # 2. Get LLM predictions for explanations, simulation trace, complexity, flowcharts etc.
        ai_analysis = await analyze_code_ai(req.code, req.language, req.level, ast_structure)
        
        return ai_analysis
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/compare")
async def compare_endpoint(req: CompareRequest):
    if not req.code_a.strip() or not req.code_b.strip():
        raise HTTPException(status_code=400, detail="Both code versions are required for comparison")
    try:
        comparison = await compare_code_ai(req.code_a, req.code_b, req.language)
        return comparison
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate-docs")
async def docs_endpoint(req: DocsRequest):
    if not req.code.strip():
        raise HTTPException(status_code=400, detail="Code is required to generate documentation")
    try:
        docs = await generate_docs_ai(req.code, req.language, req.doc_type)
        return docs
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    try:
        reply = await chat_mentor_ai(req.message, req.code, req.language, req.history)
        return {"reply": reply}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Fallback root route to serve index.html directly
@app.get("/")
async def root():
    index_path = os.path.join(BASE_DIR, "static", "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return HTMLResponse("<h2>Welcome to CodeLens AI. Frontend folder '/static' is being built.</h2>")

# Mount static files (HTML, CSS, JS) at /static
# Make sure the directory exists before mounting
os.makedirs(os.path.join(BASE_DIR, "static"), exist_ok=True)
app.mount("/static", StaticFiles(directory=os.path.join(BASE_DIR, "static")), name="static")
