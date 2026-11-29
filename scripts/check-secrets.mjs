#!/usr/bin/env node
import { execFileSync } from "node:child_process";

const PATTERNS = [
  { name: "Google API key (AIza)", re: /AIza[0-9A-Za-z_-]{35}/ },
  { name: "Google API key (AQ.)", re: /\bAQ\.[0-9A-Za-z_-]{30,}/ },
  { name: "GEMINI_API_KEY with a value", re: /GEMINI_API_KEY[ \t]*[=:][ \t]*["']?[A-Za-z0-9_.-]{12,}/ },
  { name: "Private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const BLOCKED_FILES = [/(^|\/)\.env$/, /(^|\/)\.env\.(?!example$)[^/]+$/];

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const mode = process.argv[2] ?? "--staged";
let files;
if (mode === "--all") {
  files = git(["ls-files"]).split("\n").filter(Boolean);
} else {
  files = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR"]).split("\n").filter(Boolean);
}

const problems = [];
for (const file of files) {
  const normalized = file.replace(/\\/g, "/");
  if (BLOCKED_FILES.some((re) => re.test(normalized))) {
    problems.push(`${file}: .env files must never be committed`);
    continue;
  }
  if (normalized === "scripts/check-secrets.mjs") continue;
  let content;
  try {
    content = mode === "--all" ? git(["show", `HEAD:${file}`]) : git(["show", `:${file}`]);
  } catch {
    continue;
  }
  if (content.includes("\u0000")) continue;
  for (const { name, re } of PATTERNS) {
    if (re.test(content)) problems.push(`${file}: looks like it contains a secret (${name})`);
  }
}

if (problems.length > 0) {
  console.error("Secret check FAILED:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  console.error("Remove the secret (keep it only in your untracked .env) and try again.");
  process.exit(1);
}
console.log(`Secret check passed (${files.length} file(s) scanned).`);
