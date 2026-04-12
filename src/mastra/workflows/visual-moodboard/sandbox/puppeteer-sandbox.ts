import { Sandbox } from "@vercel/sandbox"
import {
  getFilesystem,
  type MaybeRequestContext,
} from "../../../workspace/context"

export class PuppeteerSandbox {
  private sandbox: Sandbox | null = null

  async initialize(): Promise<void> {
    console.log("[PuppeteerSandbox] Creating new sandbox...")
    this.sandbox = await Sandbox.create({
      runtime: "node22",
      timeout: 300000,
    })
    console.log("[PuppeteerSandbox] Sandbox created:", this.sandbox.sandboxId)
  }

  private async installDependencies(): Promise<void> {
    console.log("[PuppeteerSandbox] Installing system dependencies...")
    try {
      await this.sandbox!.runCommand({
        cmd: "sudo",
        args: [
          "dnf",
          "install",
          "-y",
          "nss",
          "alsa-lib",
          "at-spi2-atk",
          "atk",
          "cups-libs",
          "libdrm",
          "libXcomposite",
          "libXdamage",
          "libXext",
          "libXrandr",
          "mesa-libgbm",
          "pango",
          "libxkbcommon",
          "libxshmfence",
          "dbus-glib",
          "libXcursor",
          "libXi",
          "libXtst",
        ],
      })
      console.log("[PuppeteerSandbox] System dependencies installed.")
    } catch (e) {
      console.log("[PuppeteerSandbox] Error installing system dependencies:", e)
    }

    console.log("[PuppeteerSandbox] Installing puppeteer...")
    try {
      await this.sandbox!.runCommand({
        cmd: "npm",
        args: ["install", "puppeteer"],
        cwd: "/vercel/sandbox",
      })
      console.log("[PuppeteerSandbox] Puppeteer installed.")
    } catch (e) {
      console.log("[PuppeteerSandbox] Error installing puppeteer:", e)
    }
  }

  async generatePdfFromHtml(
    htmlContent: string,
    outputFilename: string,
    context?: MaybeRequestContext
  ): Promise<{ success: boolean; filePath?: string; error?: string }> {
    if (!this.sandbox) {
      await this.initialize()
    }

    try {
      await this.installDependencies()

      console.log("[PuppeteerSandbox] Uploading HTML and script...")

      const scriptCode = `
      const puppeteer = require('puppeteer');
      const fs = require('fs');

      async function generate() {
        let browser;
        try {
          browser = await puppeteer.launch({ 
            headless: true, 
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] 
          });
          const page = await browser.newPage();
          await page.setJavaScriptEnabled(false);
          
          await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 2 });
          
          const html = fs.readFileSync('input.html', 'utf-8');
          await page.setContent(html, { waitUntil: 'networkidle2', timeout: 60000 });
          await page.addStyleTag({
            content: \`
              @page { size: 1600px 1000px; margin: 0; }
              html, body { width: 1600px !important; height: 1000px !important; margin: 0 !important; overflow: hidden !important; }
              body > *:first-child { max-width: 1600px !important; max-height: 1000px !important; overflow: hidden !important; }
            \`,
          });
          
          await page.pdf({ 
            path: 'output.pdf', 
            printBackground: true,
            width: '1600px',
            height: '1000px',
            margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
            preferCSSPageSize: true,
            pageRanges: '1'
          });
          console.log('PDF generation complete');
        } catch (e) {
          console.error('PDF generation failed:', e.message);
          throw e;
        } finally {
          if (browser) await browser.close();
        }
      }
      generate().catch(e => { process.exit(1); });
    `

      await this.sandbox!.writeFiles([
        { path: "input.html", content: Buffer.from(htmlContent) },
        { path: "script.js", content: Buffer.from(scriptCode) },
      ])

      console.log("[PuppeteerSandbox] Running puppeteer script...")
      const result = await this.sandbox!.runCommand({
        cmd: "node",
        args: ["script.js"],
        cwd: "/vercel/sandbox",
      })

      console.log(
        "[PuppeteerSandbox] Script finished with exit code:",
        result.exitCode
      )
      const stdout = await result.stdout()
      const stderr = await result.stderr()
      if (stdout) console.log("[PuppeteerSandbox] stdout:", stdout)
      if (stderr) console.error("[PuppeteerSandbox] stderr:", stderr)

      if (result.exitCode !== 0) {
        return { success: false, error: stderr || "Puppeteer execution failed" }
      }

      console.log("[PuppeteerSandbox] Downloading PDF...")
      const pdfBuffer = await this.sandbox!.readFileToBuffer({
        path: "output.pdf",
      })

      if (!pdfBuffer) {
        throw new Error("Output PDF not found in sandbox")
      }

      const filesystem = getFilesystem(context)
      try {
        await filesystem.readdir("reports")
      } catch {
        await filesystem.writeFile("reports/.keep", Buffer.from(""))
      }

      const safeFilename = `${outputFilename.replace(/[^a-zA-Z0-9-_]/g, "-")}-${Date.now()}.pdf`
      const filePath = `reports/${safeFilename}`
      await filesystem.writeFile(filePath, pdfBuffer)

      return { success: true, filePath: `reports/${safeFilename}` }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      }
    } finally {
      await this.cleanup()
    }
  }

  async cleanup(): Promise<void> {
    if (this.sandbox) {
      try {
        await this.sandbox.stop()
        console.log("[PuppeteerSandbox] Sandbox stopped")
      } catch (e) {
        console.log("[PuppeteerSandbox] Error stopping sandbox:", e)
      }
      this.sandbox = null
    }
  }
}
