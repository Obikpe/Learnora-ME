export type StaffAssistantContext = {
  title: string;
  summary: string;
  pathname: string;
};

let currentContext: StaffAssistantContext = { title: "", summary: "", pathname: "" };
const listeners = new Set<(context: StaffAssistantContext) => void>();

export function publishStaffAssistantContext(title: string, summary: string) {
  currentContext = {
    title: title.slice(0, 120),
    summary: summary.slice(0, 5000),
    pathname: typeof window !== "undefined" ? window.location.pathname : "",
  };
  listeners.forEach(listener => listener(currentContext));
}

export function getStaffAssistantContext() {
  return currentContext;
}

export function subscribeStaffAssistantContext(listener: (context: StaffAssistantContext) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
