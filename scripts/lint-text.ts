import { ESLint } from "eslint";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";

const eslint = new ESLint();
/** Exercise both installed engines with the real repository configs. */
export async function lintText(
  code: string,
  filePath = "src/app/lint-regression.tsx",
) {
  const [result] = await eslint.lintText(code, { filePath });
  const directory = mkdtempSync(path.join(tmpdir(), "lint-probe-"));
  const fixture = path.join(directory, `probe${path.extname(filePath)}`);
  try {
    writeFileSync(fixture, code);
    let output: string;
    try {
      output = execFileSync(
        "node_modules/.bin/oxlint",
        [
          "--config",
          ".oxlintrc.json",
          "--no-ignore",
          "--format",
          "json",
          fixture,
        ],
        { encoding: "utf8" },
      );
    } catch (error) {
      const failure = error as {
        status?: number;
        stdout?: string;
        stderr?: string;
      };
      if (failure.status !== 1 || !failure.stdout) throw error;
      output = failure.stdout;
    }
    const ox = JSON.parse(output) as {
      diagnostics: { code: string; severity: string; message: string }[];
    };
    return [
      ...result.messages,
      ...ox.diagnostics.map((d) => ({
        ruleId: d.code.replace(/^([^()]+)\((.+)\)$/, "$1/$2"),
        severity: d.severity === "error" ? 2 : 1,
        message: d.message,
      })),
    ];
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
