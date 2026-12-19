/** Posts JSON and throws an Error whose message can be shown to the visitor. */
export async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Couldn’t reach the server. Check your connection and try again.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error ?? "Something went wrong. Try again in a minute.");
  return result as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");
