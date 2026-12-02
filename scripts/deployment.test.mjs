import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const web = path.join(root, "apps/web");
const require = createRequire(path.join(web, "package.json"));

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), "vercount-deploy-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bin = path.join(dir, "bin");
  const maintenance = path.join(dir, ".local/lib/kamal-maintenance");
  await mkdir(bin, { recursive: true });
  await mkdir(maintenance, { recursive: true });
  const calls = path.join(dir, "calls.jsonl");
  await writeFile(calls, "");
  const mock = `#!${process.execPath}
const { appendFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const name = require("node:path").basename(process.argv[1]);
const args = process.argv.slice(2);
appendFileSync(process.env.CALLS, JSON.stringify({
  name, args, cwd: process.cwd(),
  host: process.env.DEPLOY_HOST ?? null,
  database: process.env.DATABASE_URL ?? null
}) + "\\n");
if (name === "op") {
  if (process.env.OP_EXIT) process.exit(Number(process.env.OP_EXIT));
  const file = args[args.indexOf("--env-file") + 1];
  if (file === "config/env/deploy.env") process.env.DEPLOY_HOST = "origin.test.invalid";
  else if (file === "config/env/migrate.env") process.env.DATABASE_URL = "postgres://test:test@localhost/test";
  else process.exit(98);
  const command = args.slice(args.indexOf("--") + 1);
  const result = spawnSync(command[0], command.slice(1), { stdio: "inherit", env: process.env });
  process.exit(result.status ?? 99);
}
if (name === "deploy") {
  if (process.env.DEPLOY_HOST !== "origin.test.invalid") process.exit(97);
  const selected = args.at(-1);
  if (selected === "config/deploy.web.yml") process.exit(Number(process.env.WEB_EXIT ?? 0));
  if (selected === "config/deploy.api.yml") process.exit(Number(process.env.API_EXIT ?? 0));
  process.exit(96);
}
if (name === "git") {
  process.stdout.write(process.env.MIGRATION_CHANGES ?? "");
  process.exit(Number(process.env.GIT_EXIT ?? 0));
}
if (name === "pnpm") process.exit(Number(process.env.MIGRATE_EXIT ?? 0));
`;
  for (const name of ["op", "git", "pnpm"]) {
    await writeFile(path.join(bin, name), mock, { mode: 0o755 });
  }
  await writeFile(path.join(maintenance, "deploy"), mock, { mode: 0o755 });
  return {
    dir,
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: dir, CALLS: calls },
    async calls() {
      return (await readFile(calls, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse);
    },
  };
}

function run(script, args, env) {
  return spawnSync("sh", [path.join(root, script), ...args], {
    cwd: env.HOME,
    env,
    encoding: "utf8",
  });
}

test("each service resolves its origin before invoking the shared wrapper", async (t) => {
  for (const service of ["web", "api"]) {
    await t.test(service, async (t) => {
      const f = await fixture(t);
      const result = run("scripts/kamal.sh", [service], { ...f.env, DEPLOY_HOST: "stale.invalid" });
      assert.equal(result.status, 0, result.stderr);
      const [op, deploy] = await f.calls();
      assert.equal(op.host, null);
      assert.deepEqual(op.args, [
        "run", "--env-file", "config/env/deploy.env", "--",
        path.join(f.dir, ".local/lib/kamal-maintenance/deploy"),
        "deploy", "--config-file", `config/deploy.${service}.yml`,
      ]);
      assert.equal(deploy.host, "origin.test.invalid");
      assert.equal(deploy.cwd, root);
    });
  }
});

test("maintenance preserves arguments and uses the same origin and wrapper", async (t) => {
  for (const command of [
    ["rollback", "known-good-version"],
    ["app", "exec", "--reuse", "printf 'two words'"],
    ["app", "logs", "--lines", "25"],
    ["build", "push"],
  ]) {
    await t.test(command.join(" "), async (t) => {
      const f = await fixture(t);
      const result = run("scripts/kamal.sh", ["api", ...command], f.env);
      assert.equal(result.status, 0, result.stderr);
      const calls = await f.calls();
      assert.equal(calls.length, 2);
      assert.deepEqual(calls[1].args, [...command, "--config-file", "config/deploy.api.yml"]);
      assert.equal(calls[1].host, "origin.test.invalid");
    });
  }
});

test("combined deploy runs web then API and propagates failures", async (t) => {
  for (const [name, extra, status, configs] of [
    ["success", {}, 0, ["config/deploy.web.yml", "config/deploy.api.yml"]],
    ["web failure stops API", { WEB_EXIT: "17" }, 17, ["config/deploy.web.yml"]],
    ["API failure", { API_EXIT: "18" }, 18, ["config/deploy.web.yml", "config/deploy.api.yml"]],
    ["origin resolution failure", { OP_EXIT: "19" }, 19, []],
  ]) {
    await t.test(name, async (t) => {
      const f = await fixture(t);
      const result = run("scripts/kamal.sh", ["all", "deploy"], { ...f.env, ...extra });
      assert.equal(result.status, status, result.stderr);
      assert.deepEqual((await f.calls()).filter(c => c.name === "deploy").map(c => c.args.at(-1)), configs);
    });
  }
});

test("bad selections and missing wrapper stop before resolving credentials", async (t) => {
  for (const args of [[], ["other"], ["all", "rollback", "old"]]) {
    const f = await fixture(t);
    assert.equal(run("scripts/kamal.sh", args, f.env).status, 2);
    assert.deepEqual(await f.calls(), []);
  }
  const f = await fixture(t);
  await rm(path.join(f.dir, ".local/lib/kamal-maintenance/deploy"));
  assert.equal(run("scripts/kamal.sh", ["web"], f.env).status, 1);
  assert.deepEqual(await f.calls(), []);
});

test("API and rollback hooks never resolve or run migrations", async (t) => {
  for (const extra of [
    { KAMAL_SERVICE: "vercount-api", KAMAL_COMMAND: "deploy" },
    { KAMAL_SERVICE: "vercount-web", KAMAL_COMMAND: "rollback" },
    { KAMAL_SERVICE: "vercount-api", KAMAL_COMMAND: "rollback" },
    { KAMAL_SERVICE: "vercount-web", KAMAL_COMMAND: "app", KAMAL_SUBCOMMAND: "rollback" },
  ]) {
    const f = await fixture(t);
    assert.equal(run(".kamal/hooks/pre-deploy", [], { ...f.env, ...extra }).status, 0);
    assert.deepEqual(await f.calls(), []);
  }
});

test("web hook applies committed migrations with only the migration env file", async (t) => {
  const f = await fixture(t);
  const result = run(".kamal/hooks/pre-deploy", [], {
    ...f.env, KAMAL_SERVICE: "vercount-web", KAMAL_COMMAND: "deploy",
  });
  assert.equal(result.status, 0, result.stderr);
  const [git, op, pnpm] = await f.calls();
  assert.deepEqual(git.args, ["status", "--porcelain", "--untracked-files=all", "--", "apps/web/drizzle"]);
  assert.deepEqual(op.args, ["run", "--env-file", "config/env/migrate.env", "--", "pnpm", "run", "db:migrate"]);
  assert.equal(op.database, null);
  assert.deepEqual(pnpm.args, ["run", "db:migrate"]);
  assert.equal(pnpm.database, "postgres://test:test@localhost/test");
  assert.equal(pnpm.cwd, root);
});

test("web hook stops on dirty migrations and propagates external failures", async (t) => {
  for (const [name, extra, status, names] of [
    ["dirty migrations", { MIGRATION_CHANGES: " M apps/web/drizzle/change.sql\n" }, 1, ["git"]],
    ["git failure", { GIT_EXIT: "21" }, 21, ["git"]],
    ["resolution failure", { OP_EXIT: "22" }, 22, ["git", "op"]],
    ["migration failure", { MIGRATE_EXIT: "23" }, 23, ["git", "op", "pnpm"]],
    ["unknown service", { KAMAL_SERVICE: "unknown" }, 1, []],
  ]) {
    await t.test(name, async (t) => {
      const f = await fixture(t);
      const result = run(".kamal/hooks/pre-deploy", [], {
        ...f.env, KAMAL_SERVICE: "vercount-web", KAMAL_COMMAND: "deploy", ...extra,
      });
      assert.equal(result.status, status, result.stderr);
      assert.deepEqual((await f.calls()).map(c => c.name), names);
    });
  }
});

test("Drizzle config loads with only DATABASE_URL and rejects missing or invalid URLs", () => {
  const source = `
    const assert = require("node:assert/strict");
    const config = require("./drizzle.config.ts").default;
    assert.equal(config.dbCredentials.url, "postgres://test:test@localhost/test");
    assert.equal(config.dialect, "postgresql");
  `;
  for (const value of ["postgres://test:test@localhost/test", undefined, "invalid-sensitive-value"]) {
    const result = spawnSync(process.execPath, ["--import", require.resolve("tsx"), "--eval", source], {
      cwd: web,
      env: value === undefined ? {} : { DATABASE_URL: value },
      encoding: "utf8",
    });
    if (value?.startsWith("postgres:")) {
      assert.equal(result.status, 0, result.stderr);
    } else {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /DATABASE_URL must be a valid URL/);
      assert.doesNotMatch(result.stderr, /invalid-sensitive-value/);
    }
  }
});
