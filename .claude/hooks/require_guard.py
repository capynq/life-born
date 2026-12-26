#!/usr/bin/env python3
"""PreToolUse (Bash) hook: a heavy command starts under `bun run guard --` or not at all. Exit 2 blocks; it never rewrites the command.

It reads the command as a shell would: quoted text and heredocs are words, not commands. When in doubt it lets the command by."""
import json
import os
import re
import shlex
import sys

LIGHT_RUNS = {"guard", "check", "typecheck", "board", "find", "land", "verify", "dev", "preview"}
LIGHT_FILES = re.compile(r"(?:^|/)scripts/(?:(?:guard|check|board|find|land|verify)\.ts|checks/[\w-]+\.ts)$")
CODE_FILE = re.compile(r"\.(?:[cm]?[jt]s|tsx)$")
BUN_QUIET = {"install", "i", "add", "remove", "rm", "update", "pm", "link", "unlink", "create", "init", "upgrade", "outdated", "audit", "publish", "patch", "info", "why", "build"}
BUN_QUIET_FLAGS = {"-v", "--version", "--revision", "-h", "--help"}
BUN_VALUED = {"--cwd", "-r", "--preload", "--env-file", "--config", "--filter"}
NODE_QUIET = {"-c", "--check", "-v", "--version", "-h", "--help"}
NODE_VALUED = {"-r", "--require", "--import", "--loader", "--env-file"}
KEYWORDS = {"if", "then", "else", "elif", "do", "while", "until", "!", "{", "}", "coproc"}
ASSIGNMENT = re.compile(r"[A-Za-z_]\w*\+?=")
SHELLS = {"bash", "sh", "zsh"}
# What runs the words after it, with those of its options that take the next word.
WRAPPERS = {
    "nohup": set(), "exec": set(), "builtin": set(), "time": set(), "setsid": set(),
    "nice": {"-n"}, "env": {"-u", "-C"}, "sudo": {"-u", "-g"}, "stdbuf": {"-i", "-o", "-e"}, "caffeinate": {"-t", "-w"},
    "timeout": {"-k", "-s"}, "gtimeout": {"-k", "-s"}, "arch": set(),
    "xargs": {"-I", "-n", "-P", "-L", "-E", "-s", "-d", "-a", "-J", "-R", "-S"},
}
DEPTH = 3
# Code given in the line itself is heavy when it is long or goes round.
EVAL = {"-e", "--eval", "-p", "--print", "-pe"}
LONG = 200
LOOP = re.compile(r"\bfor\s*(?:await\s*)?\(|\bwhile\s*\(|\bdo\s*\{|\.forEach\(|\bsetInterval\(")
GLOB = re.compile(r"[*?\[]")


class Command:
    """One simple command: its words, and what the line writes to its input (a heredoc, or the command before the pipe)."""

    def __init__(self, piped=None):
        self.words = []
        self.heredoc = None
        self.piped = piped


def commands(text):
    """The simple commands of a shell text, also those in $( ), backticks and subshells."""
    found = []
    scan(text, 0, "", found)
    return found


def scan(text, at, closer, found):
    """Reads from `at` up to an unmatched `closer`; returns the position after it."""
    current, word, heredocs = Command(), None, []
    drop = False

    def end_word():
        nonlocal word, drop
        if word is not None:
            if drop:
                drop = False
            else:
                current.words.append(word)
        word = None

    def end_command(pipe=False):
        nonlocal current, drop
        end_word()
        drop = False
        if current.words:
            found.append(current)
            current = Command(current if pipe else None)

    size = len(text)
    while at < size:
        char = text[at]
        if char == closer:
            end_command()
            return at + 1
        if char == "\\":
            if text[at + 1 : at + 2] != "\n":
                word = (word or "") + text[at + 1 : at + 2]
            at += 2
        elif char == "'" or text.startswith("$'", at):
            start = at + (1 if char == "'" else 2)
            stop = text.find("'", start)
            stop = size if stop < 0 else stop
            word = (word or "") + text[start:stop]
            at = stop + 1
        elif char == '"':
            word = word or ""
            at += 1
            while at < size and text[at] != '"':
                if text[at] == "\\":
                    word += text[at + 1 : at + 2]
                    at += 2
                elif text.startswith("$(", at) and not text.startswith("$((", at):
                    at = scan(text, at + 2, ")", found)
                    word += "$()"
                elif text[at] == "`":
                    at = scan(text, at + 1, "`", found)
                    word += "$()"
                else:
                    word += text[at]
                    at += 1
            at += 1
        elif text.startswith("$((", at) or (text.startswith("((", at) and word is None):
            stop = text.find("))", at)
            at = size if stop < 0 else stop + 2
            word = (word or "") + "0"
        elif text.startswith("$(", at) or text.startswith("<(", at) or text.startswith(">(", at):
            at = scan(text, at + 2, ")", found)
            word = (word or "") + "$()"
        elif text.startswith("${", at):
            stop = text.find("}", at)
            stop = size if stop < 0 else stop
            word = (word or "") + text[at : stop + 1]
            at = stop + 1
        elif char == "`":
            at = scan(text, at + 1, "`", found)
            word = (word or "") + "$()"
        elif char == "#" and word is None:
            stop = text.find("\n", at)
            at = size if stop < 0 else stop
        elif char in " \t":
            end_word()
            at += 1
        elif text.startswith("<<<", at):
            end_word()
            drop = True
            at += 3
        elif text.startswith("<<", at):
            end_word()
            mark = re.compile(r"<<(-?)[ \t]*(\\?)(?:'([^']*)'|\"([^\"]*)\"|([^\s;&|<>()]+))").match(text, at)
            if not mark:
                at += 2
                continue
            heredocs.append((mark.group(3) or mark.group(4) or mark.group(5), mark.group(1) == "-", current))
            at = mark.end()
        elif char in "<>" or text.startswith("&>", at):
            if word is not None and word.isdigit():
                word = None
            end_word()
            at += len(re.compile(r"&?[<>]+[&|]?").match(text, at).group())
            drop = True
        elif char == "\n":
            end_command()
            at += 1
            for delimiter, tabs, owner in heredocs:
                body = []
                while at < size:
                    stop = text.find("\n", at)
                    stop = size if stop < 0 else stop
                    line = text[at:stop]
                    at = stop + 1
                    if (line.lstrip("\t") if tabs else line) == delimiter:
                        break
                    body.append(line)
                owner.heredoc = "\n".join(body)
            heredocs = []
        elif char == "(" and word is not None and word.endswith("="):
            # An array: its words are data.
            at = scan(text, at + 1, ")", [])
        elif char == "(":
            end_command()
            at = scan(text, at + 1, ")", found)
        elif char == "|" and not text.startswith("||", at):
            end_command(pipe=True)
            at += 2 if text.startswith("|&", at) else 1
        elif text.startswith("||", at):
            end_command()
            at += 2
        elif char in ";&)":
            end_command()
            at += 1
        else:
            word = (word or "") + char
            at += 1
    end_command()
    return size


def unwrapped(words):
    """The words from the program on: without assignments, keywords and what only runs the rest."""
    at = 0
    while at < len(words):
        word = words[at]
        name = os.path.basename(word)
        if ASSIGNMENT.match(word) or word in KEYWORDS:
            at += 1
        elif name == "command" and words[at + 1 : at + 2] not in (["-v"], ["-V"]):
            at += 1
        elif name in WRAPPERS:
            valued = WRAPPERS[name]
            at += 1
            while at < len(words) and (words[at].startswith("-") or ASSIGNMENT.match(words[at])):
                at += 2 if words[at] in valued else 1
            if name in ("timeout", "gtimeout"):
                at += 1
        else:
            break
    return words[at:]


def target(words, valued, quiet):
    """The first word that is no option and the words after it; (None, []) when an option says nothing is run."""
    at = 0
    while at < len(words):
        if words[at].split("=")[0] in quiet:
            return None, []
        if not words[at].startswith("-"):
            return words[at], words[at + 1 :]
        at += 2 if words[at] in valued else 1
    return None, []


def builds(args):
    return target(args, {"--config", "-c", "--mode", "-m", "--port"}, set())[0] == "build"


def heavy_tool(name, args):
    """A program of node_modules, by name."""
    return name == "tsx" or (name in ("vite", "vite.js") and builds(args))


def big(code):
    return len(code) > LONG or bool(LOOP.search(code))


def evaluated(args, valued):
    """The code an option hands to bun or node, or None."""
    at = 0
    while at < len(args) and args[at].startswith("-") and args[at] != "-":
        name, has, value = args[at].partition("=")
        if name in EVAL:
            return value if has else " ".join(args[at + 1 : at + 2])
        at += 2 if args[at] in valued else 1
    return None


def fed(command):
    """What the line writes to a command's input: (text, None), (None, a file it prints), or (None, None) when it does not say."""
    if command.heredoc is not None:
        return command.heredoc, None
    source = command.piped
    rest = unwrapped(source.words) if source else []
    if not rest:
        return None, None
    name = os.path.basename(rest[0])
    if name in ("echo", "printf"):
        return "\n".join(rest[1:]).replace("\\n", "\n"), None
    if name == "cat":
        if source.heredoc is not None:
            return source.heredoc, None
        files = [word for word in rest[1:] if not word.startswith("-")]
        return None, files[0] if files else None
    return None, None


def heavy_stdin(command):
    """`bun -` or node reading its program: small code written in the line is free."""
    text, _ = fed(command)
    return text is None or big(text)


def heavy_bun(args, scripts, command):
    code = evaluated(args, BUN_VALUED)
    if code is not None:
        return big(code)
    if args[:1] == ["-"] or args[:2] == ["run", "-"]:
        return heavy_stdin(command)
    sub, rest = target(args, BUN_VALUED, BUN_QUIET_FLAGS)
    if sub is None or sub in BUN_QUIET:
        return False
    if sub == "test":
        return not {"-h", "--help"} & set(rest)
    if sub == "x":
        tool, more = target(rest, set(), set())
        return tool is not None and heavy_tool(tool, more)
    if sub == "run":
        sub, rest = target(rest, BUN_VALUED, BUN_QUIET_FLAGS)
        if sub is None:
            return False
    if "node_modules/" in sub:
        return heavy_tool(os.path.basename(sub), rest)
    if CODE_FILE.search(sub):
        return not LIGHT_FILES.search(sub)
    if sub in scripts:
        return sub not in LIGHT_RUNS
    return heavy_tool(sub, rest)


def heavy_node(args, command):
    code = evaluated(args, NODE_VALUED)
    if code is not None:
        return big(code)
    written = command.heredoc is not None or command.piped is not None
    if args[:1] == ["-"]:
        return heavy_stdin(command)
    file, rest = target(args, NODE_VALUED, NODE_QUIET)
    if file is None:
        return written and not set(args) & NODE_QUIET and heavy_stdin(command)
    name = os.path.basename(file)
    if name in ("vite", "vite.js"):
        return builds(rest)
    if name == "tsc" or file.endswith("/bin/tsc"):
        return False
    return "/" in file or bool(CODE_FILE.search(file))


def script_of(name, program, args, command):
    """The text a shell is started with or is fed, or the file it reads: (text, file)."""
    if name == "eval":
        return " ".join(args), None
    if name in SHELLS:
        for at, arg in enumerate(args):
            if re.fullmatch(r"-[a-z]*n[a-z]*", arg):
                return None, None
            if re.fullmatch(r"-[a-z]*c", arg):
                return (args[at + 1] if at + 1 < len(args) else None), None
            if arg == "-s":
                break
            if not arg.startswith("-"):
                return None, arg
        return fed(command)
    return None, program if name.endswith(".sh") and "/" in program else None


def executed(args):
    """The commands `find` runs on what it finds."""
    for at, arg in enumerate(args):
        if arg in ("-exec", "-execdir", "-ok", "-okdir"):
            inner = Command()
            for word in args[at + 1 :]:
                if word in (";", "+"):
                    break
                inner.words.append(word.replace("{}", "{}.ts"))
            yield inner


def judge(command, cwd, scripts, depth):
    """The first heavy thing one command starts, as (words, the script it stands in)."""
    rest = unwrapped(command.words)
    if not rest:
        return None
    program, args = rest[0], rest[1:]
    name = os.path.basename(program)
    # Names that xargs hands on are taken for code files.
    given = args
    if any(os.path.basename(word) == "xargs" for word in command.words[: len(command.words) - len(rest)]):
        given = [arg.replace("{}", "{}.ts") for arg in args]
        given = given if given != args else args + ["{}.ts"]
    if name == "bun":
        bad = heavy_bun(given, scripts, command)
    elif name in ("bunx", "npx"):
        tool, more = target(args, {"-p", "--package"}, set())
        bad = tool is not None and heavy_tool(tool, more)
    elif name == "node":
        bad = heavy_node(given, command)
    elif "/" in program and CODE_FILE.search(program) and not GLOB.search(program):
        bad = not LIGHT_FILES.search(program)
    else:
        bad = heavy_tool(name, args) and not set(args) & {"-v", "--version", "--help"}
    if bad:
        return rest, None
    if depth >= DEPTH:
        return None
    if name == "find":
        for inner in executed(args):
            found = judge(inner, cwd, scripts, depth + 1)
            if found:
                return found
    inner, file = script_of(name, program, args, command)
    if file is not None:
        path = os.path.join(cwd, os.path.expandvars(os.path.expanduser(file)))
        if os.path.isfile(path) and os.path.getsize(path) < 200_000:
            with open(path, encoding="utf-8", errors="replace") as handle:
                inner = handle.read()
    if not inner:
        return None
    found = heavy(inner, cwd, scripts, depth + 1)
    return (found[0], found[1] or file or f"what {name} reads") if found else None


def heavy(text, cwd, scripts, depth=0):
    """The first heavy command of a shell text that has no guard, as (words, the script it stands in)."""
    for command in commands(text):
        rest = unwrapped(command.words)
        if len(rest) > 1 and os.path.basename(rest[0]) == "cd":
            cwd = os.path.join(cwd, os.path.expandvars(os.path.expanduser(rest[-1])))
            continue
        found = judge(command, cwd, scripts, depth)
        if found:
            return found
    return None


def main():
    data = json.load(sys.stdin)
    command = data.get("tool_input", {}).get("command", "")
    root = os.environ.get("CLAUDE_PROJECT_DIR") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    try:
        with open(os.path.join(root, "package.json"), encoding="utf-8") as handle:
            scripts = set(json.load(handle).get("scripts", {}))
    except (OSError, ValueError):
        scripts = set()
    found = heavy(command, data.get("cwd") or root, scripts)
    if not found:
        return 0
    words, file = found
    said = " ".join(shlex.quote(word) for word in words)
    said = said if len(said) <= 100 else said[:97] + "..."
    where = f" (in {file})" if file else ""
    print(
        f"Blocked: `{said}`{where} is heavy and has no guard, which caps its memory and time. Write it as `bun run guard -- {said}`; "
        f"outside the repository `bun {root}/scripts/guard.ts -- {said}`. Env variables and nice go in front of that. "
        "Defaults: --gb 4 --time 600; --wait <s> queues for a place.",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:  # A hook that fails must not stop work.
        sys.exit(0)
