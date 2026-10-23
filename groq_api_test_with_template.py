import json
import os
import sys
from pathlib import Path

from groq import Groq

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# Sample inputs matching the journaling companion design
JOURNALING_PROMPT = "What felt unresolved at the end of today?"
JOURNAL_ENTRY = (
    "I finished my work early but still felt restless. I kept checking my phone "
    "instead of sitting with that feeling. Dinner with friends was fine, but I "
    "left early and now I am not sure if I was tired or avoiding something."
)
# critical | explore | supportive
RESPONSE_STYLE = "explore"

prompt_text = JOURNALING_PROMPT.strip() if JOURNALING_PROMPT.strip() else "Unprompted writing"

template_path = Path(__file__).with_name("prompt_template.txt")
template = template_path.read_text(encoding="utf-8")
prompt = template.format(
    response_style=RESPONSE_STYLE,
    journaling_prompt=prompt_text,
    journal_entry=JOURNAL_ENTRY,
)

client = Groq(
    api_key=os.environ.get("GROQ_API_KEY")
)

chat_completion = client.chat.completions.create(
    messages=[
        {
            "role": "user",
            "content": prompt,
        }
    ],
    model="openai/gpt-oss-20b",
    response_format={"type": "json_object"},
)

raw = chat_completion.choices[0].message.content
try:
    print(json.dumps(json.loads(raw), indent=2, ensure_ascii=False))
except json.JSONDecodeError:
    print(raw)
