import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const roots = ["src", "supabase", "public", ".github", "scripts", "tests", ".env.example", "vite.config.ts", "playwright.config.ts", "eslint.config.js", "index.html", "vercel.json"];
const forbidden = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["service-role secret", /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*\S+/i],
  ["secret in VITE variable", /VITE_[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|SERVICE_ROLE|PRIVATE_KEY)\s*[:=]\s*\S+/i],
  ["provider secret", /\b(?:sk_live|sk_test|rk_live|whsec)_[A-Za-z0-9]{16,}\b/],
  ["JWT literal", /eyJ[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/]
];

async function walk(path) {
  let info;
  try { info = await stat(path); } catch { return []; }
  if (info.isFile()) {
    return /\.(?:[cm]?[jt]sx?|sql|html|svg|css|ya?ml|json|webmanifest|example)$/.test(path) || path.endsWith(".env.example") ? [path] : [];
  }
  if (!info.isDirectory()) return [];
  const entries = await readdir(path);
  const result = [];
  for (const entry of entries) result.push(...await walk(join(path, entry)));
  return result;
}

const violations = [];
for (const root of roots) {
  for (const file of await walk(root)) {
    const rawContent = await readFile(file, "utf8");
    // Referenciar um secret do GitHub Actions não versiona seu valor; só esta
    // expressão exata é permitida. Valores literais continuam bloqueados.
    const content = rawContent.replace(
      /SUPABASE_SERVICE_ROLE_KEY\s*:\s*\$\{\{\s*secrets\.SUPABASE_SERVICE_ROLE_KEY\s*\}\}/g,
      "",
    );
    for (const [label, pattern] of forbidden) {
      if (pattern.test(content)) violations.push(`${file}: possível ${label}`);
    }
  }
}

for (const name of [".env", ".env.local", ".env.production", ".env.development"]) {
  try {
    await stat(name);
    violations.push(`arquivo local de ambiente não deve ser versionado: ${name}`);
  } catch {
    // Arquivos locais de ambiente ausentes não são uma violação.
  }
}

if (violations.length) {
  console.error("Falha na verificação de segredos:");
  for (const item of violations) console.error("- " + item);
  process.exitCode = 1;
} else {
  console.log("Verificação de segredos concluída sem ocorrências conhecidas.");
}
