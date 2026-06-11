export const publishPgcEvent = (payload: Record<string, unknown>, eventType: string): void => {
  const eventSource = window.pgc?.eventSystem?.getEventSource("Game");

  if (!eventSource) {
    return;
  }

  eventSource.publishEvent("Public", eventType, payload);
};
