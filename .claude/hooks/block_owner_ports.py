#!/usr/bin/env python3
"""PreToolUse (Bash) hook: blocks commands that would kill or start a server on the owner's ports 5173 and 5174."""
import json
import re
import sys

try:
    command = json.load(sys.stdin).get("tool_input", {}).get("command", "")
except (ValueError, AttributeError):
    sys.exit(0)


def refuse(why):
    print(f"Blocked: {why}. Ports 5173 and 5174 are the owner's. Your own Vite: a port in 52xx through scripts/vite.fonts.mjs; stop only what you started, by its id.", file=sys.stderr)
    sys.exit(2)


owner = re.compile(r"(?<!\d)517[34](?!\d)")
kills = re.compile(r"(?:^|[;&|(\n]|\bxargs\s+(?:-\S+\s+)*|\$\()\s*(?:sudo\s+)?(?:kill|pkill|killall|fuser\s+-\S*k)\b")

if kills.search(command) and owner.search(command):
    refuse("this kills something on an owner port")
for named in re.finditer(r"\b(?:pkill|killall)\b[^;&|\n]*\b(?:vite|node|bun)\b[^;&|\n]*", command):
    if not re.search(r"(?<!\d)52\d\d(?!\d)", named.group()):
        refuse("killing by name would take the owner's dev server with it")

prefix = r"^[\s({]*(?:[A-Za-z_]\w*=\S*\s+)*(?:(?:nice(?:\s+-n\s+-?\d+)?|nohup|exec|time)\s+)*"
starts = re.compile(prefix + r"(?:(?:bunx|npx|bun\s+x|bun\s+run|bun)\s+(?:--bun\s+)?vite|(?:\S*node_modules/\.bin/)?vite|(?:bun|npm|pnpm|yarn)\s+(?:run\s+)?(?:dev|preview))(?=$|[\s)}])")

for segment in re.split(r"&&|\|\||[;&|\n]", command):
    if not starts.match(segment) or re.search(r"\bvite\s+(?:build|--version|--help)\b", segment):
        continue
    if owner.search(segment):
        refuse("this starts a server on an owner port")
    if not re.search(r"--port[= ]\s*\d|vite\.fonts\.mjs", segment):
        refuse("without a port this starts on 5173")
