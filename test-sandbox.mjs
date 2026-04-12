import { Sandbox } from "@vercel/sandbox"

async function test() {
  const sandbox = await Sandbox.create({ runtime: "node22", timeout: 300000 })
  console.log("Sandbox created:", sandbox.sandboxId)
  
  console.log("Installing dnf packages...");
  const dnf = await sandbox.runCommand({ 
    cmd: "sudo", 
    args: ["dnf", "install", "-y", "nss", "alsa-lib", "at-spi2-atk", "atk", "cups-libs", "libdrm", "libXcomposite", "libXdamage", "libXext", "libXrandr", "mesa-libgbm", "pango", "libxkbcommon", "libxshmfence", "dbus-glib", "libXcursor", "libXi", "libXtst"] 
  });
  console.log("dnf code:", dnf.exitCode, await dnf.stderr());
  
  console.log("Installing puppeteer...");
  await sandbox.runCommand({ cmd: "npm", args: ["install", "puppeteer"], cwd: "/vercel/sandbox" })
  
  const scriptLines = [
    "const puppeteer = require('puppeteer');",
    "async function run() {",
    "  try {",
    "    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });",
    "    console.log('Browser launched successfully!');",
    "    await browser.close();",
    "  } catch (e) {",
    "    console.error('Launch failed:', e.message);",
    "  }",
    "}",
    "run();"
  ];
  
  await sandbox.writeFiles([{ path: "test.js", content: Buffer.from(scriptLines.join("\n")) }]);
  const result = await sandbox.runCommand({ cmd: "node", args: ["test.js"], cwd: "/vercel/sandbox" });
  
  console.log("exit:", result.exitCode);
  console.log("stdout:", await result.stdout());
  console.log("stderr:", await result.stderr());
  
  await sandbox.stop()
}

test().catch(console.error)
