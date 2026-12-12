import { verifyCertificateUnified, type UnifiedCertificate } from './supabase'

export type { UnifiedCertificate }

// Sertifika sayfaları için tekil sertifika getirme
export async function getCertificate(identifier: string) {
  const result = await verifyCertificateUnified(identifier)
  return result.success ? result.certificate : null
}
