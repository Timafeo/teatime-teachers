import { orchestratorInstruction, orchestratorJsonSchema, parseOrchestratorDecision } from "@teatime/client-ai";
import { NextResponse } from "next/server";
import { callEgress } from "../../../../../lib/egress";
import { loadSchoolOpenAi, mediaText, modelFor, schoolModelIds, textCapability } from "../../../../../lib/school-media";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const school = await loadSchoolOpenAi(body);
  if ("response" in school) return school.response;
  const prompt = mediaText(body?.prompt);
  const brief = mediaText(body?.brief);
  if (!prompt) return NextResponse.json({ error: "That request could not be sent." }, { status: 400 });
  const written = [{ kind: "reply", instruction: prompt }];
  const ids = await schoolModelIds(school);
  const model = ids ? modelFor(ids, "low", textCapability()) : "";
  if (!model) return NextResponse.json({ parts: written });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await callEgress("/complete", {
      ciphertext: school.ciphertext,
      nonce: school.nonce,
      provider: "openai",
      model,
      messages: [
        { role: "system", content: orchestratorInstruction },
        { role: "user", content: brief || prompt },
      ],
      schemaName: "orchestrator_decision",
      schema: orchestratorJsonSchema,
    });
    const parsed = parseOrchestratorDecision(result?.text);
    if (!parsed.ok) continue;
    if (!parsed.decision.understood) return NextResponse.json({ parts: written });
    return NextResponse.json({ parts: parsed.decision.parts });
  }
  return NextResponse.json({ parts: written });
}
