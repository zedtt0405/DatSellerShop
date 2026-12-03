import { useEffect, useState } from 'react'
import { fetchCommunes, fetchProvinces, type AddressCommune, type AddressProvince } from '../../api/addressKit.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

type AddressLocationSelectsProps = {
  province: string
  ward: string
  disabled?: boolean
  onChangeProvince: (provinceName: string) => void
  onChangeWard: (wardName: string) => void
}

function AddressLocationSelects({
  province,
  ward,
  disabled = false,
  onChangeProvince,
  onChangeWard,
}: AddressLocationSelectsProps) {
  const [provinces, setProvinces] = useState<AddressProvince[]>([])
  const [loadingProvinces, setLoadingProvinces] = useState(true)
  const [provincesError, setProvincesError] = useState<string | null>(null)

  const [communes, setCommunes] = useState<AddressCommune[]>([])
  const [loadingCommunes, setLoadingCommunes] = useState(false)
  const [communesError, setCommunesError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    void fetchProvinces(controller.signal)
      .then((list) => {
        if (!active) {
          return
        }
        setProvinces(list)
        setProvincesError(null)
      })
      .catch((caught: unknown) => {
        if (!active || (caught instanceof Error && caught.name === 'AbortError')) {
          return
        }
        setProvincesError('Không tải được danh sách tỉnh/thành phố.')
      })
      .finally(() => {
        if (active) {
          setLoadingProvinces(false)
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const matchedProvince = provinces.find((item) => item.name === province) ?? null

  useEffect(() => {
    if (!matchedProvince) {
      return
    }
    const controller = new AbortController()
    let active = true
    queueMicrotask(() => {
      if (active) {
        setLoadingCommunes(true)
        setCommunesError(null)
      }
    })
    void fetchCommunes(matchedProvince.code, controller.signal)
      .then((list) => {
        if (!active) {
          return
        }
        setCommunes(list)
      })
      .catch((caught: unknown) => {
        if (!active || (caught instanceof Error && caught.name === 'AbortError')) {
          return
        }
        setCommunesError('Không tải được danh sách phường/xã.')
        setCommunes([])
      })
      .finally(() => {
        if (active) {
          setLoadingCommunes(false)
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [matchedProvince])

  return (
    <>
      <label className="block text-xs font-semibold text-ink">
        Tỉnh / Thành phố
        <select
          value={province}
          disabled={disabled || loadingProvinces}
          onChange={(event) => {
            onChangeProvince(event.target.value)
            onChangeWard('')
            if (!event.target.value) {
              setCommunes([])
            }
          }}
          className={`mt-1.5 min-h-10 w-full border border-line bg-white px-3 text-sm font-normal text-ink ${focusRing}`}
        >
          <option value="">
            {loadingProvinces
              ? 'Đang tải tỉnh/thành phố...'
              : provincesError
                ? provincesError
                : '-- Chọn Tỉnh / Thành phố --'}
          </option>
          {province && !matchedProvince ? <option value={province}>{province}</option> : null}
          {provinces.map((item) => (
            <option key={item.code} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-xs font-semibold text-ink">
        Phường / Xã
        <select
          value={ward}
          disabled={disabled || !matchedProvince || loadingCommunes}
          onChange={(event) => onChangeWard(event.target.value)}
          className={`mt-1.5 min-h-10 w-full border border-line bg-white px-3 text-sm font-normal text-ink disabled:bg-neutral-100 ${focusRing}`}
        >
          <option value="">
            {!matchedProvince
              ? '-- Chọn Tỉnh / Thành phố trước --'
              : loadingCommunes
                ? 'Đang tải phường/xã...'
                : communesError
                  ? communesError
                  : '-- Chọn Phường / Xã --'}
          </option>
          {ward && !communes.some((c) => c.name === ward) ? <option value={ward}>{ward}</option> : null}
          {communes.map((item) => (
            <option key={item.code} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
    </>
  )
}

export default AddressLocationSelects
