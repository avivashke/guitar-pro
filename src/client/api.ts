/** JSON request helper shared by the UI and the components it is tested through. */
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const body = (await response.json().catch(() => {
    throw new Error('Could not reach server. Please try again.')
  })) as T & { error?: string }
  if (!response.ok) throw new Error(body.error || 'Request failed.')
  return body
}
