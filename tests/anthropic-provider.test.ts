import { afterEach, describe, expect, it, vi } from "vitest";

import { AnthropicProvider } from "../server/provider.ts";

// Exercises the real SDK request and response path against a fake endpoint,
// so an SDK upgrade that changes request shape or parsing fails here.
function fakeMessagesApi(replyText: string) {
  const calls: { url: string; body: any }[] = [];
  vi.stubGlobal("fetch", async (url: unknown, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(
      JSON.stringify({
        id: "msg_test", type: "message", role: "assistant", model: "test-model",
        stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: "text", text: replyText }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  return calls;
}

const answers = [{ question: "What brings you in today?", answer: "Headaches most mornings." }];

afterEach(() => vi.unstubAllGlobals());

describe("AnthropicProvider against a fake Messages API", () => {
  it("sends the interview as one user turn and parses the next question", async () => {
    const reply = { urgent: false, urgentReason: "", done: false, phaseLabel: "Symptoms", question: "When did they start?" };
    const calls = fakeMessagesApi(JSON.stringify(reply));
    const result = await new AnthropicProvider("sk-test", "test-model").nextQuestion(answers as never);

    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe("https://api.anthropic.com/v1/messages");
    expect(call.body.model).toBe("test-model");
    expect(call.body.max_tokens).toBe(600);
    expect(call.body.messages).toHaveLength(1);
    expect(call.body.messages[0].role).toBe("user");
    expect(result).toEqual(reply);
  });

  it("rejects a reply with no usable text", async () => {
    fakeMessagesApi("   ");
    await expect(new AnthropicProvider("sk-test", "test-model").nextQuestion(answers as never)).rejects.toThrow(/empty response/);
  });
});
