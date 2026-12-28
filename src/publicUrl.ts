// Public files are relative to the document when the same build is mounted at different paths.
export const publicUrl = (path: string) => import.meta.env.BASE_URL + path.replace(/^\/+/, '')
