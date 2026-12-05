import json
import os
from pathlib import Path
 
from flask import Flask, jsonify, request, send_from_directory
from groq import Groq
 
ROOT = Path(__file__).resolve().parent
app = Flask(__name__)
 
MODEL = "openai/gpt-oss-20b"
VALID_STYLES = {"critical", "explore", "supportive"}
MAX_ENTRY_CHARS = 10_000
 
TEMPLATE = (ROOT / "prompt_template.txt").read_text(encoding="utf-8")
 
_client = None
 
 
def get_client():
    """Reads GROQ_API_KEY from the environment. Never hardcode it."""
    global _client
    if _client is None:
        key = os.environ.get("GROQ_API_KEY")
        if not key:
            raise RuntimeError("GROQ_API_KEY is not set")
        _client = Groq(api_key=key)
    return _client
 
 
@app.get("/")
def index():
    return send_from_directory(ROOT, "index.html")
 
 
@app.get("/<path:filename>")
def frontend(filename):
    allowed = {"index.html", "app.js", "styles.css"}
    if filename not in allowed:
        return jsonify(error="not found"), 404
    return send_from_directory(ROOT, filename)
 
 
@app.post("/api/journal")
def generate_journal_response():
    """
    Request JSON:
      {
        "journal_entry": "required, string",
        "journaling_prompt": "optional, string (empty = unprompted writing)",
        "response_style": "optional: critical | explore | supportive (default: explore)"
      }
    Response: the JSON object produced by the model (see prompt_template.txt).
    """
    data = request.get_json(silent=True) or {}
 
    journal_entry = str(data.get("journal_entry", "")).strip()
    if not journal_entry:
        return jsonify(error="journal_entry is required"), 400
    if len(journal_entry) > MAX_ENTRY_CHARS:
        return jsonify(error=f"journal_entry exceeds {MAX_ENTRY_CHARS} characters"), 400
 
    response_style = str(data.get("response_style", "explore")).strip().lower()
    if response_style not in VALID_STYLES:
        return jsonify(error=f"response_style must be one of {sorted(VALID_STYLES)}"), 400
 
    journaling_prompt = str(data.get("journaling_prompt", "")).strip() or "Unprompted writing"
 
    prompt = TEMPLATE.format(
        response_style=response_style,
        journaling_prompt=journaling_prompt,
        journal_entry=journal_entry,
    )
 
    try:
        completion = get_client().chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model=MODEL,
            response_format={"type": "json_object"},
        )
        result = json.loads(completion.choices[0].message.content)
    except json.JSONDecodeError:
        return jsonify(error="Model returned invalid JSON"), 502
    except Exception as exc:  # network/API errors
        app.logger.exception("Groq request failed")
        return jsonify(error="Upstream model request failed", detail=str(exc)), 502
 
    return jsonify(result)
 
 
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
