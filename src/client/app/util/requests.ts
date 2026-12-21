export const postJson = (
  url?: string,
  data?: object,
  options?: RequestInit,
) => {
  const opts = options || {
    method: 'POST',
    mode: 'same-origin',
    cache: 'no-cache',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(data ?? {}),
  }
  return fetch(url ?? '', opts)
}

export const postFormData = (
  url: string,
  data: FormData,
  options?: RequestInit,
) => {
  const opts = options || {
    method: 'POST',
    mode: 'same-origin',
    cache: 'no-cache',
    credentials: 'include',
    body: data,
  }
  return fetch(url, opts)
}

export const patch = (url?: string, data?: object, options?: RequestInit) => {
  const opts = options || {
    method: 'PATCH',
    mode: 'same-origin',
    cache: 'no-cache',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(data ?? {}),
  }

  return fetch(url ?? '', opts)
}

export const patchFormData = (
  url: string,
  data: FormData,
  options?: RequestInit,
) => {
  const opts = options || {
    method: 'PATCH',
    mode: 'same-origin',
    cache: 'no-cache',
    credentials: 'include',
    body: data,
  }

  return fetch(url, opts)
}

export const get = (url: string, options?: RequestInit) => {
  const opts = options || {
    method: 'GET',
    mode: 'same-origin',
    cache: 'no-cache',
    credentials: 'include',
  }

  return fetch(url, opts)
}
