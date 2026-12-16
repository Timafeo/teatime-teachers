export async function readOrgChatStream(
  response: Response,
  handlers: {
    onDelta: (text: string) => void;
    onModel?: (model: string) => void;
    onProgress?: (item: { id: string; message: string; state: "active" | "done" | "skip" }) => void;
  },
) {
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || "The organizational key could not complete that request.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let any = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") {
        if (!any) throw new Error("The organizational key could not complete that request.");
        return;
      }
      try {
        const payload = JSON.parse(data) as {
          delta?: string;
          model?: string;
          error?: string;
          progress?: { id: string; message: string; state: "active" | "done" | "skip" };
        };
        if (payload.error) throw new Error(payload.error);
        if (payload.progress) handlers.onProgress?.(payload.progress);
        if (payload.model) handlers.onModel?.(payload.model);
        if (payload.delta) {
          any = true;
          handlers.onDelta(payload.delta);
        }
      } catch (caught) {
        if (caught instanceof SyntaxError) continue;
        throw caught;
      }
    }
  }
  if (!any) throw new Error("The organizational key could not complete that request.");
}
