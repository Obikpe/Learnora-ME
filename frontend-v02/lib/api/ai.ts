import { request, streamRequest } from "./client";

export type AILearningContext = { course_id?: string; lesson_id?: string; assessment_id?: string; learner_context?: string };
type AIClientTime = { timestamp_ms: number; timezone: string };

const clientTimeContext = (): AIClientTime | undefined => {
  if (typeof window === "undefined") return undefined;
  let timezone = "UTC";
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch {}
  return { timestamp_ms: Date.now(), timezone };
};

const requestPayload = (message: string, feature: string, conversation_id?: string, context?: AILearningContext) => ({
  message, feature, conversation_id, ...(context || {}), client_time: clientTimeContext()
});

export const askAI = (message: string, feature = "tutor", conversation_id?: string, context?: AILearningContext) =>
  request<any>("/ai/ask", { method: "POST", body: JSON.stringify(requestPayload(message, feature, conversation_id, context)) });
export const conversations = () => request<any>("/ai/conversations");
export const conversation = (id: string) => request<any>("/ai/conversations/" + encodeURIComponent(id));
export const archiveConversation = (id: string) =>
  request<any>("/ai/conversations/" + encodeURIComponent(id) + "/archive", { method: "POST" });
export const deleteConversation = (id: string) =>
  request<any>("/ai/conversations/" + encodeURIComponent(id), { method: "DELETE" });
export const learnerMemory = () => request<any>("/ai/memory");
export const updateLearnerMemory = (id: string, content: string) =>
  request<any>("/ai/memory/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ content }) });
export const deleteLearnerMemory = (id: string) =>
  request<any>("/ai/memory/" + encodeURIComponent(id), { method: "DELETE" });
export const clearLearnerMemory = () => request<any>("/ai/memory", { method: "DELETE" });
export const aiUsage = () => request<any>("/ai/usage");

export const askAIStream = async (
  message: string,
  feature = "tutor",
  conversation_id?: string,
  context?: AILearningContext,
  onToken?: (token: string) => void,
  signal?: AbortSignal,
  onMeta?: (data: any) => void,
) => {
  let completion: any;
  await streamRequest(
    "/ai/ask?stream=true",
    { method: "POST", body: JSON.stringify(requestPayload(message, feature, conversation_id, context)), signal },
    (event, data) => {
      if (event === "meta") onMeta?.(data);
      if (event === "token" && typeof data?.text === "string") onToken?.(data.text);
      if (event === "done") completion = data;
    },
  );
  if (!completion) throw new Error("The AI response stream ended before completion.");
  return completion;
};
