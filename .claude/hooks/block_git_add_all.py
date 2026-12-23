#!/usr/bin/env python3
"""PreToolUse (Bash) hook: blocks staging everything. Exit 2 blocks; it never rewrites the command."""
import json
import re
import sys

try:
    command = json.load(sys.stdin).get("tool_input", {}).get("command", "")
except (ValueError, AttributeError):
    sys.exit(0)

bare = re.sub(r"\"([^\"]*)\"|'([^']*)'", lambda m: (m.group(1) or m.group(2) or "Q") if re.fullmatch(r"\S*", m.group(1) or m.group(2) or "") else "Q", command)
git = r"\bgit(?:\s+(?:-[Cc]\s+\S+|--?[a-zA-Z][\w-]*(?:=\S+)?))*\s+"
add_all = re.compile(git + r"add\s+(?:[^;&|\n]*\s)?(?:-[a-zA-Z]*[Au][a-zA-Z]*|--all|--update|\./?|\*|:/|:\(top\))(?=$|[\s;&|)])")
commit_all = re.compile(git + r"commit\s+(?:[^;&|\n]*\s)?(?:-[a-zA-Z]*a[a-zA-Z]*|--all)(?=$|[\s;&|)])")

if add_all.search(bare) or commit_all.search(bare):
    print("Blocked: stage by explicit paths, or commit with `bun run land -- -F <file> <paths...>`. Others edit this tree.", file=sys.stderr)
    sys.exit(2)
