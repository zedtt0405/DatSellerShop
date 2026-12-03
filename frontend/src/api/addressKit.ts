export type AddressProvince = {
  code: string
  name: string
  administrativeLevel?: string
}

export type AddressCommune = {
  code: string
  name: string
  administrativeLevel?: string
  provinceCode?: string
  provinceName?: string
}

const BASE_URL = '/address-kit/2025-07-01'

let cachedProvinces: AddressProvince[] | null = null
const cachedCommunes = new Map<string, AddressCommune[]>()

export async function fetchProvinces(signal?: AbortSignal): Promise<AddressProvince[]> {
  if (cachedProvinces) {
    return cachedProvinces
  }
  const response = await fetch(`${BASE_URL}/provinces`, { signal })
  if (!response.ok) {
    throw new Error('Không tải được danh sách tỉnh/thành phố.')
  }
  const data = (await response.json()) as { provinces?: AddressProvince[] }
  const list = Array.isArray(data.provinces) ? data.provinces : []
  cachedProvinces = list
  return list
}

export async function fetchCommunes(provinceCode: string, signal?: AbortSignal): Promise<AddressCommune[]> {
  const existing = cachedCommunes.get(provinceCode)
  if (existing) {
    return existing
  }
  const response = await fetch(`${BASE_URL}/provinces/${encodeURIComponent(provinceCode)}/communes`, { signal })
  if (!response.ok) {
    throw new Error('Không tải được danh sách phường/xã.')
  }
  const data = (await response.json()) as { communes?: AddressCommune[] }
  const list = Array.isArray(data.communes) ? data.communes : []
  cachedCommunes.set(provinceCode, list)
  return list
}
