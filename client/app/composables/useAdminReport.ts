import type {
  BookWithSubject,
  ProfileRow,
  StudySessionWithRelations,
  SubjectRow,
} from '~/composables/useStudyTracker'
import type { Database } from '~/types/database.types'

export interface UserStudyReport {
  profile: ProfileRow
  subjects: SubjectRow[]
  books: BookWithSubject[]
  currentlyStudyingBooks: BookWithSubject[]
  sessions: StudySessionWithRelations[]
  totalStudySeconds: number
  lastStudiedAt: string | null
}

export function useAdminReport() {
  const client = useSupabaseClient<Database>()

  const profiles = useState<ProfileRow[]>('admin_profiles', () => [])
  const subjects = useState<SubjectRow[]>('admin_subjects', () => [])
  const books = useState<BookWithSubject[]>('admin_books', () => [])
  const sessions = useState<StudySessionWithRelations[]>('admin_sessions', () => [])
  const loading = useState<boolean>('admin_loading', () => false)
  const loadError = useState<string | null>('admin_load_error', () => null)

  async function loadAdminReport() {
    loading.value = true
    loadError.value = null

    try {
      const { data: isAllowed, error: rpcError } = await client.rpc('is_admin')
      if (rpcError || !isAllowed) {
        loadError.value = 'Admin access is restricted to dassourav3738@gmail.com.'
        return false
      }

      const [profilesRes, subjectsRes, booksRes, sessionsRes] = await Promise.all([
        client.from('profiles').select('*').order('created_at', { ascending: true }),
        client.from('subjects').select('*').order('name', { ascending: true }),
        client
          .from('books')
          .select('*, subjects (id, name, color)')
          .order('updated_at', { ascending: false }),
        client
          .from('study_sessions')
          .select('*, subjects (id, name, color), books (id, title, author)')
          .order('started_at', { ascending: false }),
      ])

      const firstError =
        profilesRes.error || subjectsRes.error || booksRes.error || sessionsRes.error
      if (firstError) {
        loadError.value = firstError.message
        return false
      }

      profiles.value = profilesRes.data ?? []
      subjects.value = subjectsRes.data ?? []
      books.value = (booksRes.data ?? []) as BookWithSubject[]
      sessions.value = (sessionsRes.data ?? []) as StudySessionWithRelations[]
      return true
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : 'Failed to load admin report.'
      return false
    } finally {
      loading.value = false
    }
  }

  const profileMap = computed(() => {
    const map = new Map<string, ProfileRow>()
    for (const p of profiles.value) {
      map.set(p.id, p)
    }
    return map
  })

  const userReports = computed<UserStudyReport[]>(() => {
    const subjectsByUser = new Map<string, SubjectRow[]>()
    for (const s of subjects.value) {
      const list = subjectsByUser.get(s.user_id) ?? []
      list.push(s)
      subjectsByUser.set(s.user_id, list)
    }

    const booksByUser = new Map<string, BookWithSubject[]>()
    for (const b of books.value) {
      const list = booksByUser.get(b.user_id) ?? []
      list.push(b)
      booksByUser.set(b.user_id, list)
    }

    const sessionsByUser = new Map<string, StudySessionWithRelations[]>()
    for (const sess of sessions.value) {
      const list = sessionsByUser.get(sess.user_id) ?? []
      list.push(sess)
      sessionsByUser.set(sess.user_id, list)
    }

    return profiles.value
      .map((profile) => {
        const userSubjects = subjectsByUser.get(profile.id) ?? []
        const userBooks = booksByUser.get(profile.id) ?? []
        const userSessions = sessionsByUser.get(profile.id) ?? []
        const totalStudySeconds = userSessions.reduce(
          (acc, s) => acc + (s.duration_seconds ?? 0),
          0,
        )
        const lastStudiedAt = userSessions[0]?.started_at ?? null

        return {
          profile,
          subjects: userSubjects,
          books: userBooks,
          currentlyStudyingBooks: userBooks.filter(b => b.status === 'studying'),
          sessions: userSessions,
          totalStudySeconds,
          lastStudiedAt,
        }
      })
      .sort((a, b) => b.totalStudySeconds - a.totalStudySeconds)
  })

  const totalPlatformSeconds = computed(() =>
    sessions.value.reduce((acc, s) => acc + (s.duration_seconds ?? 0), 0),
  )

  const totalCurrentlyStudying = computed(() =>
    books.value.filter(b => b.status === 'studying').length,
  )

  return {
    profiles,
    subjects,
    books,
    sessions,
    profileMap,
    userReports,
    totalPlatformSeconds,
    totalCurrentlyStudying,
    loading,
    loadError,
    loadAdminReport,
  }
}
