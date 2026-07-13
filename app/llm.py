import os
import json
import httpx
from typing import List, Dict, Any, Optional

# System instructions to configure Gemini as an elite coding mentor
ANALYZE_SYSTEM_INSTRUCTION = """
You are CodeLens AI, an advanced, friendly, and elite AI coding mentor and code explainer.
You must analyze the user's source code and return a detailed report strictly in JSON format.
Your output must be a single JSON object matching this schema:
{
  "language": "detected programming language (lowercase)",
  "explanation": {
    "beginner": "A very friendly, conceptual explanation for absolute beginners. Avoid jargon. Use analogies.",
    "advanced": "An in-depth, technical explanation for experienced developers. Mention design patterns, performance, and language-specific details.",
    "story": "A story-like metaphor explanation of the code (e.g. 'A chef reading a recipe...'). Make it creative and engaging!"
  },
  "line_by_line": [
    {
      "line": 1,
      "code": "first line of code",
      "explanation": "Simple line explanation"
    }
  ],
  "execution_steps": [
    {
      "step": 1,
      "line": 2,
      "variables": { "variable_name": "value" },
      "stack": ["main", "function_name"],
      "memory": { "reference_id": "value or structure representation" },
      "explanation": "Description of what occurs at this step (e.g. loop variable increments, call stack pushes)."
    }
  ],
  "bugs": [
    {
      "line": 3,
      "type": "error" or "warning" or "security",
      "message": "Detailed description of the bug or potential issue",
      "fix": "Corrected code snippet for this issue"
    }
  ],
  "optimization": {
    "original_complexity": "e.g. O(N^2)",
    "optimized_complexity": "e.g. O(N log N)",
    "suggestions": "Bullet points describing how to optimize the code",
    "optimized_code": "Full optimized version of the code"
  },
  "complexity": {
    "time": "e.g. O(N)",
    "space": "e.g. O(1)",
    "explanation": "Why the code has this time and space complexity."
  },
  "learning_roadmap": {
    "level_assessment": "Short assessment of user code quality (Beginner, Intermediate, or Expert)",
    "next_concepts": [
      {
        "name": "Concept name",
        "description": "Short explanation of why they should learn this next and how it applies."
      }
    ]
  },
  "graph": {
    "nodes": [
      { "id": "id1", "type": "function" or "class" or "variable", "label": "display label" }
    ],
    "edges": [
      { "from": "id1", "to": "id2", "type": "calls" or "inherits" or "uses" }
    ]
  },
  "flowchart": "Mermaid.js flowchart code starting with 'graph TD' representing the logical control flow of this code. IMPORTANT: Do NOT use unquoted special characters like brackets, parentheses, quotes, or braces inside node labels as this causes syntax errors in Mermaid. Instead, wrap any text containing brackets/parentheses in double quotes, e.g., A[\"print(x)\"] instead of A(print(x))."
}

Do not include any markdown backticks or text before/after the JSON. Output ONLY the raw JSON string.
Ensure that the 'execution_steps' section contains a logical step-by-step trace of how the program runs (e.g. if there's a loop, trace a few iterations).
"""

COMPARE_SYSTEM_INSTRUCTION = """
You are CodeLens AI. Compare the two versions of the code provided and return a structured JSON report.
Output strictly in JSON format matching this schema:
{
  "differences": "Summary of major differences in structure, readability, and execution flow",
  "better_version": "Version A" or "Version B" or "Draw",
  "comparison_details": "Detailed reason why one is better than the other, referencing best practices",
  "complexity_a": "e.g. Time: O(N^2), Space: O(N)",
  "complexity_b": "e.g. Time: O(N), Space: O(1)",
  "suggestions": "Suggestions to improve both versions further"
}
Do not include any markdown backticks or text before/after the JSON. Output ONLY the raw JSON.
"""

DOCS_SYSTEM_INSTRUCTION = """
You are CodeLens AI. Generate professional documentation for the provided code based on the requested doc_type ('readme', 'function', 'api', 'comments').
Return a JSON object matching this schema:
{
  "documentation": "Markdown text containing the requested documentation, OR the code with comments inline if 'comments' was requested."
}
Do not include any markdown backticks or text before/after the JSON. Output ONLY the raw JSON.
"""

async def call_gemini(prompt: str, system_instruction: str = None) -> str:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set. Please add your key to the .env file.")
    
    # Try using gemini-2.5-flash, fall back if needed
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    
    headers = {
        "Content-Type": "application/json"
    }
    
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.2
        }
    }
    
    if system_instruction:
        payload["systemInstruction"] = {
            "parts": [
                {"text": system_instruction}
            ]
        }
        
    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(url, json=payload, headers=headers)
        if response.status_code != 200:
            raise Exception(f"Gemini API Error {response.status_code}: {response.text}")
        
        result = response.json()
        try:
            return result["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError) as e:
            raise Exception(f"Failed to parse Gemini response: {result}. Error: {str(e)}")

async def analyze_code_ai(code: str, language: str, level: str, ast_structure: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    prompt = f"""
Analyze this {language} code.
User current level: {level}
Parsed AST structure details (use these to enrich the explanation and graph if relevant):
{json.dumps(ast_structure, indent=2) if ast_structure else "No static AST available."}

Code to analyze:
```
{code}
```
"""
    raw_response = await call_gemini(prompt, ANALYZE_SYSTEM_INSTRUCTION)
    try:
        data = json.loads(raw_response)
        # Merge AST structure functions/classes into the graph if LLM graph is empty or simple
        if ast_structure and ("graph" not in data or not data["graph"].get("nodes")):
            data["graph"] = ast_structure.get("graph", {"nodes": [], "edges": []})
        return data
    except json.JSONDecodeError:
        # Fallback if LLM output has surrounding markdown or extra text
        clean_text = raw_response.strip()
        if clean_text.startswith("```json"):
            clean_text = clean_text[7:]
        if clean_text.endswith("```"):
            clean_text = clean_text[:-3]
        try:
            return json.loads(clean_text)
        except Exception:
            raise Exception(f"Failed to decode response as JSON: {raw_response}")

async def compare_code_ai(code_a: str, code_b: str, language: str) -> Dict[str, Any]:
    prompt = f"""
Compare the following two versions of {language} code.

--- VERSION A ---
{code_a}

--- VERSION B ---
{code_b}
"""
    raw_response = await call_gemini(prompt, COMPARE_SYSTEM_INSTRUCTION)
    try:
        return json.loads(raw_response)
    except json.JSONDecodeError:
        clean_text = raw_response.strip()
        if clean_text.startswith("```json"):
            clean_text = clean_text[7:]
        if clean_text.endswith("```"):
            clean_text = clean_text[:-3]
        return json.loads(clean_text)

async def generate_docs_ai(code: str, language: str, doc_type: str) -> Dict[str, Any]:
    prompt = f"""
Generate documentation of type '{doc_type}' for the following {language} code:
```
{code}
```
"""
    raw_response = await call_gemini(prompt, DOCS_SYSTEM_INSTRUCTION)
    try:
        return json.loads(raw_response)
    except json.JSONDecodeError:
        clean_text = raw_response.strip()
        if clean_text.startswith("```json"):
            clean_text = clean_text[7:]
        if clean_text.endswith("```"):
            clean_text = clean_text[:-3]
        return json.loads(clean_text)

async def chat_mentor_ai(message: str, code: str, language: str, history: List[Any]) -> str:
    # Build history context
    history_prompt = ""
    for msg in history:
        role_label = "Student" if msg.role == "user" else "AI Mentor"
        history_prompt += f"{role_label}: {msg.content}\n"
        
    prompt = f"""
You are CodeLens AI, the student's personal friendly AI coding mentor.
We are discussing the following {language} code snippet:
```
{code}
```

Conversation History:
{history_prompt}

Student's latest question:
"{message}"

Provide a clear, helpful, and encouraging response as a mentor. Use code snippets and bullet points where helpful.
"""
    
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set.")
        
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.5
        }
    }
    
    async with httpx.AsyncClient(timeout=40.0) as client:
        response = await client.post(url, json=payload, headers={"Content-Type": "application/json"})
        if response.status_code != 200:
            raise Exception(f"Gemini API Chat Error: {response.text}")
        
        result = response.json()
        return result["candidates"][0]["content"]["parts"][0]["text"]
