import { parseArgs } from "node:util";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createEmployee } from "../auth/employees.js";
import { runMigrations, sqlite } from "../db/index.js";

function promptHidden(question: string): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
  });
  if (!values.email || !values.name) {
    throw new Error("usage: npm run employee:create -- --email <email> --name <name>");
  }
  const password = process.env.EMPLOYEE_PASSWORD ?? (await promptHidden("Password: "));

  runMigrations();
  await createEmployee({ email: values.email, name: values.name, password });
  console.log(`Employee ${values.email.trim().toLowerCase()} created`);
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => sqlite.close());
