export async function auth(action, body) {
  let response;
  try {
    response = await fetch("/api/auth/" + action, {
      credentials: "same-origin",
      cache: "no-store",
      method: body ? "POST" : "GET",
      ...(body && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error("Connection failed. Check the backend and try again.");
  }
  const data = await response.json().catch(() => null);
  if (action === "me" && response.status === 401) return null;
  if (!response.ok || !data)
    throw new Error(
      data?.error || "Cannot reach the API. Check the server on port 5000.",
    );
  return action === "me" ? data.user : data;
}
