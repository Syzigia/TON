import { mastra } from "./src/mastra/index.ts"

async function test() {
  console.log("Starting moodboard workflow...")
  const workflow = mastra.getWorkflow("visualMoodboardWorkflow")
  const run = await workflow.createRun()

  console.log("Executing run...")
  const result = await run.start({
    inputData: {
      topic: "Fintech Startup Landing Page",
      projectType: "web",
      industry: "fintech",
    },
  })

  console.log("Result:", JSON.stringify(result, null, 2))
}

test().catch(console.error)
