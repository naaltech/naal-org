import { createClient } from '@supabase/supabase-js'

// Supabase konfigürasyonu
const supabaseUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false
  }
})

const hasValidCredentials = Boolean(supabaseUrl && supabaseAnonKey)

// Helper function to check credentials before making requests
function checkCredentials() {
  if (!hasValidCredentials) {
    return {
      success: false,
      error: 'Supabase bağlantısı yapılandırılmamış'
    }
  }
  return null
}

// Birleşik sertifika tipi (eski PDF sertifikaları da 2026-10-31'de dijital sertifikaya taşındı)
export interface UnifiedCertificate {
  created_at: string
  given: string
  date: string
  cert_name?: string
  head?: string
  creator?: string
  pdf_link?: string
  from?: string
  uid?: string
  file_id?: string
  type: 'pdf' | 'standard'
}

interface VerifiedCertificate {
  kod: string
  alici: string
  baslik: string | null
  veren: string | null
  tarih: string | null
  olusturma: string | null
}

const NOT_FOUND = { success: false as const, error: 'Sertifika bulunamadı veya geçersiz' }

// Sertifika doğrulama: sertifika tablosu herkese kapalıdır; dogrula_sertifika işlevi yalnız kodu bilinen tek
// sertifikayı döner (liste vermez, yükleyen e-postasını göstermez).
export async function verifyCertificateUnified(identifier: string) {
  const code = identifier.trim()
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(code)) return NOT_FOUND

  const credentialError = checkCredentials()
  if (credentialError) return credentialError

  const { data, error } = await supabase.rpc('dogrula_sertifika', { aranan: code })
  if (error) {
    console.error('Sertifika doğrulanırken hata oluştu:', error.message)
    return { success: false as const, error: 'Sertifika şu anda doğrulanamıyor, lütfen biraz sonra tekrar deneyin' }
  }

  const cert = (data as VerifiedCertificate[] | null)?.[0]
  if (!cert) return NOT_FOUND

  return {
    success: true as const,
    certificate: {
      created_at: cert.olusturma ?? '',
      given: cert.alici,
      date: cert.tarih ?? '',
      head: cert.baslik ?? undefined,
      creator: cert.veren ?? undefined,
      file_id: cert.kod,
      type: 'standard' as const,
    } satisfies UnifiedCertificate,
  }
}

// Kulüp tipi tanımı
export interface Club {
  id: number
  created_at: string
  code: string | null
  description: string | null
  instagram: string | null
  owners: string | null
  logo: string | null
  title: string | null
  urls: string | null
  /** Dizinde kapatılan kulüp sitede gösterilmez. */
  is_active?: boolean
}

export const isOpenClub = (club: Pick<Club, 'is_active'>) => club.is_active !== false

// Instagram post tipi tanımı
export interface InstagramPost {
  id: number
  created_at: string
  name: string | null
  user_name: string | null
  time: string | null
  description: string | null
  image_links: { links: string[] } | null
  post_link: string | null
}

// Tüm kulüpleri getir
export async function getAllClubs() {
  try {
    const { data, error } = await supabase
      .from('clubs')
      .select('*')
      .order('title', { ascending: true })

    if (error) {
      throw error
    }

    return {
      success: true,
      clubs: (data as Club[]).filter(isOpenClub)
    }
  } catch (error) {
    return {
      success: false,
      error: 'Kulüpler yüklenirken hata oluştu'
    }
  }
}

// ID ile kulüp getir
export async function getClubById(id: number) {
  try {
    const { data, error } = await supabase
      .from('clubs')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      throw error
    }

    if (!isOpenClub(data as Club)) {
      return { success: false, error: 'Kulüp bulunamadı' }
    }

    return {
      success: true,
      club: data as Club
    }
  } catch (error) {
    return {
      success: false,
      error: 'Kulüp bulunamadı'
    }
  }
}

// Kulüp URL'lerini parse et (virgülle ayrılmış)
export function parseClubUrls(urls: string | null): string[] {
  if (!urls) return []
  return urls.split(',').map(url => url.trim()).filter(url => url.length > 0)
}

// Kulüp Instagram hesaplarını parse et (virgülle ayrılmış)
export function parseClubInstagram(instagram: string | null): string[] {
  if (!instagram) return []
  return instagram.split(',').map(ig => ig.trim()).filter(ig => ig.length > 0)
}

// Kulüp özelinde Instagram postlarını getir
export async function getInstagramPostsByClub(clubInstagramAccounts: string[], limit: number = 8) {
  try {
    if (clubInstagramAccounts.length === 0) {
      return {
        success: true,
        posts: [],
        totalCount: 0
      }
    }

    // @ işaretini kaldır ve küçük harfe çevir
    const cleanAccounts = clubInstagramAccounts.map(account => 
      account.replace(/^@/, '').toLowerCase()
    )

    const { data, error, count } = await supabase
      .from('posts_instagram')
      .select('*', { count: 'exact' })
      .in('user_name', cleanAccounts)
      .order('time', { ascending: false })
      .limit(limit)

    if (error) {
      throw error
    }

    return {
      success: true,
      posts: data as InstagramPost[],
      totalCount: count || 0
    }
  } catch (error) {
    return {
      success: false,
      error: 'Instagram postları yüklenirken hata oluştu',
      posts: [],
      totalCount: 0
    }
  }
}

// Instagram postlarını getir - pagination desteği ile
export async function getInstagramPosts(limit: number = 10, offset: number = 0) {
  try {
    const { data, error, count } = await supabase
      .from('posts_instagram')
      .select('*', { count: 'exact' })
      .order('time', { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) {
      throw error
    }

    return {
      success: true,
      posts: data as InstagramPost[],
      totalCount: count || 0,
      hasMore: (offset + limit) < (count || 0)
    }
  } catch (error) {
    return {
      success: false,
      error: 'Instagram postları yüklenirken hata oluştu',
      posts: [],
      totalCount: 0,
      hasMore: false
    }
  }
}

// Tek bir Instagram postunu ID ile getir
export async function getInstagramPostById(id: number) {
  try {
    const { data, error } = await supabase
      .from('posts_instagram')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      throw error
    }

    return {
      success: true,
      post: data as InstagramPost
    }
  } catch (error) {
    return {
      success: false,
      error: 'Instagram postu bulunamadı',
      post: null
    }
  }
}

// Instagram post ekle
export async function addInstagramPost(post: Omit<InstagramPost, 'id' | 'created_at'>) {
  try {
    const { data, error } = await supabase
      .from('posts_instagram')
      .insert([post])
      .select()
      .single()

    if (error) {
      throw error
    }

    return {
      success: true,
      post: data as InstagramPost
    }
  } catch (error) {
    return {
      success: false,
      error: 'Instagram post eklenirken hata oluştu'
    }
  }
}

// Instagram post güncelle
export async function updateInstagramPost(id: number, updates: Partial<Omit<InstagramPost, 'id' | 'created_at'>>) {
  try {
    const { data, error } = await supabase
      .from('posts_instagram')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      throw error
    }

    return {
      success: true,
      post: data as InstagramPost
    }
  } catch (error) {
    return {
      success: false,
      error: 'Instagram post güncellenirken hata oluştu'
    }
  }
}

// Instagram post sil
export async function deleteInstagramPost(id: number) {
  try {
    const { error } = await supabase
      .from('posts_instagram')
      .delete()
      .eq('id', id)

    if (error) {
      throw error
    }

    return {
      success: true
    }
  } catch (error) {
    return {
      success: false,
      error: 'Instagram post silinirken hata oluştu'
    }
  }
}

// Instagram post resim linklerini parse et
export function parseInstagramImages(imageLinks: { links: string[] } | null): string[] {
  if (!imageLinks || !imageLinks.links) return []
  return imageLinks.links.filter(link => link && link.trim().length > 0)
}

// URL kısaltıcı için interface
export interface ShortUrl {
  id: number
  created_at: string
  club_code: string | null
  path: string | null
  redirect: string | null
}

// Club code ve path'e göre URL bulma fonksiyonu
export async function getShortUrlByClubCodeAndPath(clubCode: string, path: string) {
  try {
    const { data, error } = await supabase
      .from('url')
      .select('*')
      .eq('club_code', clubCode)
      .eq('path', path)
      .single()

    if (error) {
      throw error
    }

    return {
      success: true,
      shortUrl: data as ShortUrl
    }
  } catch (error) {
    return {
      success: false,
      error: 'URL bulunamadı'
    }
  }
}

// Tüm club code'larını getirme fonksiyonu
export async function getAllClubCodes() {
  try {
    const { data, error } = await supabase
      .from('clubs')
      .select('code')
      .not('code', 'is', null)

    if (error) {
      throw error
    }

    return {
      success: true,
      clubCodes: data.map((club: { code: string | null }) => club.code).filter(Boolean) as string[]
    }
  } catch (error) {
    return {
      success: false,
      error: 'Club code\'ları getirilemedi'
    }
  }
}
