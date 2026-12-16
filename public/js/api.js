/** Klien REST API tipis berbasis fetch. Cookie sesi dikirim otomatis (same-origin). */
export async function api(path, { method = 'GET', body } = {}) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {}
  };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${path}`, options);
  } catch {
    const err = new Error('Tidak dapat terhubung ke server. Periksa koneksi Anda.');
    err.code = 'NETWORK_ERROR';
    err.status = 0;
    throw err;
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new Error((data && data.message) || `Permintaan gagal (HTTP ${res.status})`);
    err.code = data && data.error ? data.error : 'HTTP_ERROR';
    err.status = res.status;
    throw err;
  }
  return data;
}
