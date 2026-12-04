import type { BookStatus, Database } from '~/types/database.types'

export type ProfileRow = Database['public']['Tables']['profiles']['Row']
export type SubjectRow = Database['public']['Tables']['subjects']['Row']
export type BookRow = Database['public']['Tables']['books']['Row']
export type StudySessionRow = Database['public']['Tables']['study_sessions']['Row']

export interface BookWithSubject extends BookRow {
  subjects?: Pick<SubjectRow, 'id' | 'name' | 'color'> | null
}

export interface StudySessionWithRelations extends StudySessionRow {
  subjects?: Pick<SubjectRow, 'id' | 'name' | 'color'> | null
  books?: Pick<BookRow, 'id' | 'title' | 'author'> | null
}

export const ADMIN_EMAIL = 'dassourav3738@gmail.com'

export const SUBJECT_COLORS = [
  '#2563eb', // Blue
  '#0d9488', // Teal
  '#7c3aed', // Violet
  '#d97706', // Amber
  '#dc2626', // Red
  '#059669', // Emerald
  '#db2777', // Pink
  '#4f46e5', // Indigo
] as const

export function useStudyTracker() {
  const client = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  const userId = computed(() => user.value?.sub ?? null)
  const userEmail = computed(() => {
    const claims = user.value as (Record<string, unknown> & { email?: string }) | null
    return typeof claims?.email === 'string' ? claims.email : ''
  })

  const isAdmin = computed(() => {
    const claims = user.value as
      | (Record<string, unknown> & { app_metadata?: { role?: string } })
      | null
    const roleFromJwt = claims?.app_metadata?.role === 'admin'
    const emailMatches = userEmail.value.toLowerCase() === ADMIN_EMAIL
    return roleFromJwt && emailMatches
  })

  const profile = useState<ProfileRow | null>('study_profile', () => null)
  const subjects = useState<SubjectRow[]>('study_subjects', () => [])
  const books = useState<BookWithSubject[]>('study_books', () => [])
  const sessions = useState<StudySessionWithRelations[]>('study_sessions', () => [])
  const loading = useState<boolean>('study_loading', () => false)
  const loadError = useState<string | null>('study_load_error', () => null)

  const currentlyStudyingBooks = computed(() =>
    books.value.filter(book => book.status === 'studying'),
  )

  const totalStudySeconds = computed(() =>
    sessions.value.reduce((acc, s) => acc + (s.duration_seconds || 0), 0),
  )

  const subjectTotals = computed(() => {
    const map = new Map<string, number>()
    for (const s of sessions.value) {
      map.set(s.subject_id, (map.get(s.subject_id) ?? 0) + (s.duration_seconds || 0))
    }
    return map
  })

  async function fetchOwnProfile() {
    if (!userId.value) return
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId.value)
      .maybeSingle()

    if (!error && data) {
      profile.value = data
    }
  }

  async function loadAll() {
    if (!userId.value) {
      profile.value = null
      subjects.value = []
      books.value = []
      sessions.value = []
      return
    }

    loading.value = true
    loadError.value = null

    try {
      await fetchOwnProfile()

      // Explicitly scope personal dashboard queries to userId so admin's personal view
      // stays isolated from the All Users Report view.
      const [subjectsRes, booksRes, sessionsRes] = await Promise.all([
        client
          .from('subjects')
          .select('*')
          .eq('user_id', userId.value)
          .order('name', { ascending: true }),
        client
          .from('books')
          .select('*, subjects (id, name, color)')
          .eq('user_id', userId.value)
          .order('updated_at', { ascending: false }),
        client
          .from('study_sessions')
          .select('*, subjects (id, name, color), books (id, title, author)')
          .eq('user_id', userId.value)
          .order('started_at', { ascending: false }),
      ])

      const firstError = subjectsRes.error || booksRes.error || sessionsRes.error
      if (firstError) {
        loadError.value = firstError.message
        return
      }

      subjects.value = subjectsRes.data ?? []
      books.value = (booksRes.data ?? []) as BookWithSubject[]
      sessions.value = (sessionsRes.data ?? []) as StudySessionWithRelations[]
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : 'Failed to load study data.'
    } finally {
      loading.value = false
    }
  }

  async function updateDisplayName(fullName: string) {
    if (!userId.value) return { error: 'Not authenticated.' }
    const trimmed = fullName.trim()
    const { data, error } = await client
      .from('profiles')
      .update({ full_name: trimmed || null })
      .eq('id', userId.value)
      .select()
      .single()

    if (error) return { error: error.message }
    profile.value = data
    return { error: null }
  }

  async function createSubject(payload: { name: string; color: string }) {
    if (!userId.value) return { error: 'Not authenticated.' }
    const trimmed = payload.name.trim()
    if (!trimmed) return { error: 'Subject name is required.' }

    const { data, error } = await client
      .from('subjects')
      .insert({
        user_id: userId.value,
        name: trimmed,
        color: payload.color,
      })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        return { error: `Subject "${trimmed}" already exists.` }
      }
      return { error: error.message }
    }

    subjects.value = [...subjects.value, data].sort((a, b) => a.name.localeCompare(b.name))
    return { error: null, data }
  }

  async function deleteSubject(id: string) {
    const { error } = await client.from('subjects').delete().eq('id', id)
    if (error) {
      if (error.code === '23503') {
        return {
          error: 'Cannot delete this subject because books or study sessions reference it. Remove those first.',
        }
      }
      return { error: error.message }
    }
    subjects.value = subjects.value.filter(s => s.id !== id)
    return { error: null }
  }

  async function createBook(payload: {
    subject_id: string
    title: string
    author?: string
    status: BookStatus
    current_page?: number | null
    total_pages?: number | null
    notes?: string
  }) {
    if (!userId.value) return { error: 'Not authenticated.' }
    const title = payload.title.trim()
    if (!title) return { error: 'Book or study title is required.' }
    if (!payload.subject_id) return { error: 'Please select a subject.' }

    const { data, error } = await client
      .from('books')
      .insert({
        user_id: userId.value,
        subject_id: payload.subject_id,
        title,
        author: payload.author?.trim() || null,
        status: payload.status,
        current_page: payload.current_page ?? null,
        total_pages: payload.total_pages ?? null,
        notes: payload.notes?.trim() || null,
      })
      .select('*, subjects (id, name, color)')
      .single()

    if (error) return { error: error.message }
    books.value = [data as BookWithSubject, ...books.value]
    return { error: null, data }
  }

  async function updateBook(
    id: string,
    patch: Partial<{
      status: BookStatus
      current_page: number | null
      total_pages: number | null
      notes: string | null
    }>,
  ) {
    const { data, error } = await client
      .from('books')
      .update(patch)
      .eq('id', id)
      .select('*, subjects (id, name, color)')
      .single()

    if (error) return { error: error.message }
    books.value = books.value.map(b => (b.id === id ? (data as BookWithSubject) : b))
    return { error: null }
  }

  async function deleteBook(id: string) {
    const { error } = await client.from('books').delete().eq('id', id)
    if (error) return { error: error.message }
    books.value = books.value.filter(b => b.id !== id)
    return { error: null }
  }

  async function createStudySession(payload: {
    subject_id: string
    book_id?: string | null
    study_topic: string
    started_at: string
    ended_at: string
    notes?: string
  }) {
    if (!userId.value) return { error: 'Not authenticated.' }
    const topic = payload.study_topic.trim()
    if (!payload.subject_id) return { error: 'Please choose a subject from your subject list.' }
    if (!topic) return { error: 'Please enter what you studied.' }

    const { data, error } = await client
      .from('study_sessions')
      .insert({
        user_id: userId.value,
        subject_id: payload.subject_id,
        book_id: payload.book_id || null,
        study_topic: topic,
        started_at: payload.started_at,
        ended_at: payload.ended_at,
        notes: payload.notes?.trim() || null,
      })
      .select('*, subjects (id, name, color), books (id, title, author)')
      .single()

    if (error) return { error: error.message }
    sessions.value = [data as StudySessionWithRelations, ...sessions.value].sort(
      (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime(),
    )
    return { error: null, data }
  }

  async function deleteStudySession(id: string) {
    const { error } = await client.from('study_sessions').delete().eq('id', id)
    if (error) return { error: error.message }
    sessions.value = sessions.value.filter(s => s.id !== id)
    return { error: null }
  }

  return {
    user,
    userId,
    userEmail,
    isAdmin,
    profile,
    subjects,
    books,
    sessions,
    loading,
    loadError,
    currentlyStudyingBooks,
    totalStudySeconds,
    subjectTotals,
    loadAll,
    updateDisplayName,
    createSubject,
    deleteSubject,
    createBook,
    updateBook,
    deleteBook,
    createStudySession,
    deleteStudySession,
  }
}
